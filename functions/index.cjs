const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { setGlobalOptions } = require('firebase-functions/v2');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { randomUUID, createHash } = require('node:crypto');
setGlobalOptions({
  ...require('./region.json'),
  serviceAccount: 'khalmg-runtime@' + process.env.GCLOUD_PROJECT + '.iam.gserviceaccount.com',
  minInstances: 0,
  maxInstances: 1,
  concurrency: 10,
  timeoutSeconds: 30,
});
initializeApp();
const db = getFirestore(),
  auth = getAuth();
const requireAccess = (condition) => {
  if (!condition)
    throw new HttpsError('permission-denied', 'Нет доступа или приглашение недействительно');
};
function field(value, max = 100) {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    throw new HttpsError('invalid-argument', 'Проверьте поля');
  return value.trim();
}
function key(v) {
  const id = field(v);
  requireAccess(/^[a-zA-Z0-9_-]+$/.test(id));
  return id;
}
const profiles = db.collection('profiles'),
  groups = db.collection('groups'),
  invites = db.collection('invites');
const audit = db.collection('audit');
const person = (p) => ({
  id: p.id,
  name: p.name,
  role: p.admin ? 'Администратор' : p.teacher ? 'Преподаватель' : 'Ученик',
});
function log(tx, p, action, target, group = '') {
  tx.create(audit.doc(), { actor: person(p), action, target, group, at: Date.now() });
}
function active(p, token) {
  requireAccess(p?.status === 'active' && (!p.sessionCutoff || token?.auth_time > p.sessionCutoff));
}
function signed(req) {
  requireAccess(req.auth?.uid && req.auth.token.email_verified === true);
  return profiles.doc(req.auth.uid);
}
async function actor(tx, req) {
  const p = (await tx.get(signed(req))).data();
  active(p, req.auth.token);
  return p;
}
function transaction(action) {
  return onCall((req) =>
    db.runTransaction(async (tx) => action(tx, await actor(tx, req), req.data || {}, req)),
  );
}
async function byId(tx, id) {
  const found = await tx.get(profiles.where('id', '==', key(id)).limit(2));
  requireAccess(found.size === 1);
  return found.docs[0];
}
function manages(p, g) {
  return g && (p.admin || (p.teacher && g.teacher === p.id));
}
async function managed(tx, p, id) {
  const snap = await tx.get(groups.doc(key(id)));
  requireAccess(manages(p, snap.data()));
  return snap;
}
// Old clients may read an existing active profile, never create one.
exports.registerProfile = transaction(async (tx, p) => p);
exports.createGroup = transaction(async (tx, p, d) => {
  requireAccess(p.admin || p.teacher);
  const ref = groups.doc(randomUUID()),
    title = field(d.title);
  tx.create(ref, {
    id: ref.id,
    title,
    teacher: p.id,
    teacherName: p.name,
    members: [],
    access: [p.id],
  });
  log(tx, p, 'Создана группа', title, ref.id);
  return ref.id;
});
function include(tx, snapshot, p, inviter) {
  const g = snapshot.data();
  requireAccess(g.teacher !== p.id && !g.members.some((m) => m.id === p.id));
  const membership = { id: p.id, name: p.name, invitedBy: person(inviter), joinedAt: Date.now() };
  tx.update(snapshot.ref, {
    members: [...g.members, membership],
    access: FieldValue.arrayUnion(p.id),
  });
  return { groups: FieldValue.arrayUnion(g.id), enrolled: true };
}
const hash = (token) => createHash('sha256').update(token).digest('hex');
const validInvite = (inv) => inv?.status === 'pending' && inv.expires > Date.now();
async function invitationScope(tx, p, d) {
  if (d.role === 'teacher') {
    requireAccess(p.admin && !d.group);
    return null;
  }
  requireAccess(d.role === 'student');
  return (await managed(tx, p, d.group)).data();
}
async function recipient(email) {
  try {
    return await auth.getUserByEmail(email);
  } catch (e) {
    if (e.code !== 'auth/user-not-found') throw e;
    try {
      return await auth.createUser({ email });
    } catch (cause) {
      if (cause.code === 'auth/email-already-exists') return auth.getUserByEmail(email);
      throw new HttpsError('invalid-argument', 'Не удалось подготовить аккаунт. Проверьте адрес.');
    }
  }
}
exports.invite = onCall(async (req) => {
  const d = req.data || {};
  if (d.action === 'list' || d.action === 'revoke') {
    return db.runTransaction(async (tx) => {
      const p = await actor(tx, req);
      requireAccess(p.admin || p.teacher);
      if (d.action === 'list') {
        const source = p.admin ? invites : invites.where('invitedBy.id', '==', p.id);
        const snapshots = await tx.get(source);
        return snapshots.docs.flatMap((doc) => {
          const { uid, issuerUid, setupHash, ...inv } = doc.data();
          return uid && issuerUid
            ? [
                {
                  ...inv,
                  id: doc.id,
                  status: inv.status === 'pending' && !validInvite(inv) ? 'expired' : inv.status,
                },
              ]
            : [];
        });
      }
      const snap = await tx.get(invites.doc(key(d.id))),
        inv = snap.data();
      requireAccess(validInvite(inv) && (p.admin || inv.issuerUid === req.auth.uid));
      tx.update(snap.ref, { status: 'revoked' });
      log(tx, p, 'Отозвано приглашение', inv.name, inv.group);
    });
  }
  requireAccess(d.action === 'create');
  const email = field(d.email, 254).toLowerCase(),
    name = field(d.name);
  requireAccess(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
  // Never create an Auth account before checking the issuer's scope.
  await db.runTransaction(async (tx) => invitationScope(tx, await actor(tx, req), d));
  const user = await recipient(email);
  requireAccess(!user.disabled && user.uid !== req.auth.uid);
  const token = randomUUID();
  await db.runTransaction(async (tx) => {
    const p = await actor(tx, req),
      g = await invitationScope(tx, p, d);
    const old = (await tx.get(profiles.doc(user.uid))).data();
    if (old)
      requireAccess(
        old.status !== 'blocked' && (g ? !g.access.includes(old.id) : !old.teacher && !old.admin),
      );
    const prior = await tx.get(invites.where('uid', '==', user.uid));
    for (const doc of prior.docs) {
      const inv = doc.data();
      if (inv.group === (g?.id || '') && validInvite(inv)) {
        tx.update(doc.ref, { status: 'revoked' });
        log(tx, p, 'Заменено приглашение', inv.name, inv.group);
      }
    }
    const createdAt = Date.now();
    tx.create(invites.doc(hash(token)), {
      email,
      name,
      uid: user.uid,
      role: d.role,
      group: g?.id || '',
      title: g?.title || '',
      invitedBy: person(p),
      issuerUid: req.auth.uid,
      createdAt,
      expires: createdAt + 86400000,
      status: 'pending',
    });
    log(tx, p, d.role === 'teacher' ? 'Приглашён преподаватель' : 'Приглашён ученик', name, g?.id);
  });
  return token;
});
// Preparing the password email grants no membership or privilege. The emailed
// reference cannot be used to recover the original chat link or another address.
async function findInvitation(tx, token) {
  if (!token.startsWith('setup.')) return tx.get(invites.doc(hash(token)));
  const setup = token.slice(6);
  requireAccess(/^[a-f0-9]{64}$/.test(setup));
  const result = await tx.get(invites.where('setupHash', '==', hash(setup)).limit(2));
  requireAccess(result.size === 1);
  return result.docs[0];
}
exports.join = onCall(async (req) => {
  const starting = req.data?.action === 'prepare';
  const ref = starting ? null : signed(req);
  const token = field(req.data?.token);
  const email = starting ? field(req.data.email, 254).toLowerCase() : null;
  if (starting) {
    requireAccess(
      /^(?:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|setup\.[0-9a-f]{64})$/.test(token),
    );
  }
  const user = starting ? null : await auth.getUser(ref.id);
  if (!starting)
    requireAccess(!user.disabled && user.emailVerified && user.email === req.auth.token.email);
  return db.runTransaction(async (tx) => {
    const snap = await findInvitation(tx, token),
      inv = snap.data();
    requireAccess(validInvite(inv) && inv.uid && inv.issuerUid);
    if (starting) requireAccess(inv.email === email);
    else requireAccess(inv.uid === user.uid && inv.email === user.email.toLowerCase());
    const issuer = (await tx.get(profiles.doc(inv.issuerUid))).data();
    requireAccess(
      issuer?.status === 'active' &&
        issuer.id === inv.invitedBy.id &&
        (!issuer.inviteCutoff || inv.createdAt > issuer.inviteCutoff),
    );
    if (starting) {
      await invitationScope(tx, issuer, inv);
      const target = (await tx.get(profiles.doc(inv.uid))).data();
      requireAccess(
        target?.status !== 'blocked' &&
          (!target?.inviteCutoff || inv.createdAt > target.inviteCutoff),
      );
      // Re-sending keeps the same invitation valid. Never persist the clear reference.
      const setup = token.startsWith('setup.') ? token.slice(6) : hash('invite-setup:' + token);
      if (!inv.setupHash) tx.update(snap.ref, { setupHash: hash(setup) });
      return setup;
    }
    const old = (await tx.get(ref)).data();
    if (old?.status && old.status !== 'pending') active(old, req.auth.token);
    if (old?.inviteCutoff) requireAccess(inv.createdAt > old.inviteCutoff);
    const p =
      old?.status === 'active'
        ? old
        : {
            id: old?.id || randomUUID(),
            name: inv.name,
            email: inv.email,
            teacher: false,
            admin: false,
            local: false,
            invitedBy: inv.invitedBy,
            createdAt: Date.now(),
            status: 'active',
          };
    if (req.data.preview === true) {
      if (inv.role === 'student') await managed(tx, issuer, inv.group);
      return { invitedBy: inv.invitedBy, title: inv.title, role: inv.role };
    }
    let patch;
    if (inv.role === 'teacher') {
      requireAccess(issuer.admin && !p.teacher && !p.admin);
      patch = { teacher: true };
    } else {
      requireAccess(inv.role === 'student');
      const group = await managed(tx, issuer, inv.group);
      patch = include(tx, group, p, issuer);
    }
    tx.set(ref, { ...p, ...patch }, { merge: true });
    tx.update(snap.ref, { status: 'accepted', acceptedAt: Date.now(), acceptedBy: p.id });
    log(
      tx,
      p,
      inv.role === 'teacher' ? 'Получены права преподавателя' : 'Вступление в группу',
      issuer.name,
      inv.group,
    );
    return inv.group;
  });
});

async function setBlocked(req, d) {
  requireAccess(typeof d.blocked === 'boolean');
  const op = randomUUID();
  const target = await db.runTransaction(async (tx) => {
    const p = await actor(tx, req);
    requireAccess(p.admin);
    const snap = await byId(tx, d.id),
      u = snap.data();
    requireAccess(p.id !== u.id && !u.admin && ['active', 'blocked'].includes(u.status));
    requireAccess(!u.operation || u.operationAt < Date.now() - 60000);
    requireAccess(d.blocked || u.status === 'blocked');
    const sent = await tx.get(invites.where('issuerUid', '==', snap.id));
    const received = await tx.get(invites.where('uid', '==', snap.id));
    for (const doc of [...sent.docs, ...received.docs])
      if (validInvite(doc.data())) tx.update(doc.ref, { status: 'revoked' });
    // Keep access closed until all Auth operations have completed successfully.
    tx.update(snap.ref, {
      operation: op,
      operationAt: Date.now(),
      status: 'blocked',
      inviteCutoff: Date.now(),
      sessionCutoff: Math.floor(Date.now() / 1000),
    });
    log(tx, p, d.blocked ? 'Блокировка' : 'Запрошена разблокировка', u.name);
    return snap.ref;
  });
  try {
    await auth.updateUser(target.id, { disabled: d.blocked });
    await auth.revokeRefreshTokens(target.id);
  } catch {
    await target.update({ operation: FieldValue.delete(), authPending: true });
    throw new HttpsError(
      'unavailable',
      'Доступ закрыт. Повторите операцию для синхронизации входа.',
    );
  }
  await db.runTransaction(async (tx) => {
    const p = await actor(tx, req),
      u = (await tx.get(target)).data();
    requireAccess(p.admin && u.operation === op);
    tx.update(target, {
      operation: FieldValue.delete(),
      operationAt: FieldValue.delete(),
      authPending: false,
      status: d.blocked ? 'blocked' : 'active',
      sessionCutoff: Math.floor(Date.now() / 1000),
    });
    log(tx, p, d.blocked ? 'Аккаунт заблокирован' : 'Разблокировка', u.name);
  });
}
// Keep the previous endpoint name so old clients cannot use direct role assignment.
exports.addMember = onCall(async (req) => {
  const d = req.data || {};
  if (d.action === 'block') return setBlocked(req, d);
  return db.runTransaction(async (tx) => {
    const p = await actor(tx, req);
    if (d.action === 'rename') {
      const name = field(d.name);
      const all = await tx.get(groups.where('access', 'array-contains', p.id));
      for (const doc of all.docs) {
        const g = doc.data();
        tx.update(
          doc.ref,
          g.teacher === p.id
            ? { teacherName: name }
            : { members: g.members.map((m) => (m.id === p.id ? { ...m, name } : m)) },
        );
      }
      tx.update(signed(req), { name });
      log(tx, p, 'Изменено имя', name);
      return;
    }
    if (d.action === 'list') {
      requireAccess(p.admin);
      const people = await tx.get(profiles),
        events = await tx.get(audit.orderBy('at', 'desc').limit(200));
      return {
        users: people.docs.map((doc) => {
          const { id, name, admin, teacher, email, createdAt, invitedBy, status, authPending } =
            doc.data();
          return { id, name, admin, teacher, email, createdAt, invitedBy, status, authPending };
        }),
        events: events.docs.map((doc) => doc.data()),
      };
    }
    requireAccess(['enrol', 'remove', 'transfer'].includes(d.action));
    const group = await managed(tx, p, d.group),
      g = group.data();
    if (d.action === 'enrol') {
      requireAccess(p.admin);
      tx.update(signed(req), include(tx, group, p, p));
      log(tx, p, 'Самостоятельное вступление', g.title, g.id);
      return;
    }
    if (d.action === 'remove') {
      requireAccess(g.members.some((m) => m.id === d.id));
      const target = await byId(tx, d.id),
        u = target.data();
      const remaining = (u.groups || []).filter((id) => id !== g.id);
      const pending = await tx.get(invites.where('uid', '==', target.id));
      for (const doc of pending.docs)
        if (doc.get('group') === g.id && validInvite(doc.data()))
          tx.update(doc.ref, { status: 'revoked' });
      tx.update(group.ref, {
        access: FieldValue.arrayRemove(u.id),
        members: g.members.filter((m) => m.id !== u.id),
      });
      tx.update(target.ref, { groups: remaining, enrolled: remaining.length > 0 });
      log(tx, p, 'Исключение из группы', u.name, g.id);
      return;
    }
    requireAccess(p.admin && d.action === 'transfer');
    const target = await byId(tx, d.id),
      u = target.data();
    requireAccess((u.teacher || u.admin) && u.status === 'active' && g.teacher !== u.id);
    // Teaching replaces student membership only in this group.
    const pending = await tx.get(invites.where('group', '==', g.id));
    for (const doc of pending.docs)
      if (validInvite(doc.data())) tx.update(doc.ref, { status: 'revoked' });
    const members = g.members.filter((m) => m.id !== u.id);
    const remaining = (u.groups || []).filter((id) => id !== g.id);
    tx.update(target.ref, { groups: remaining, enrolled: remaining.length > 0 });
    tx.update(group.ref, {
      members,
      access: [u.id, ...members.map((m) => m.id)],
      teacher: u.id,
      teacherName: u.name,
    });

    log(tx, p, 'Назначен преподаватель', u.name, g.id);
  });
});
exports.report = transaction(async (tx, p, d) => {
  const group = groups.doc(key(d.group)),
    g = (await tx.get(group)).data();
  requireAccess(g?.members.some((m) => m.id === p.id));
  const assignment = key(d.assignment),
    a = (await tx.get(group.collection('work').doc(assignment))).data();
  const { count, tasks } = d;
  requireAccess(
    a &&
      Number.isInteger(count) &&
      count >= 0 &&
      count <= a.words.length &&
      Array.isArray(tasks) &&
      tasks.length <= a.tasks.length &&
      tasks.every(
        (n, i) => Number.isInteger(n) && n >= 0 && n < a.tasks.length && (!i || n > tasks[i - 1]),
      ),
  );
  const ref = group.collection('scores').doc(assignment + '_' + p.id);
  const old = (await tx.get(ref)).data();
  if (old?.count === count && old.tasks.join() === tasks.join()) return;
  tx.set(ref, {
    assignment,
    student: p.id,
    count,
    tasks,
    updatedAt: !old && !count && !tasks.length ? 0 : Date.now(),
  });
});
