const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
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
  const title = field(d.title);
  const legacy = d.requestId === undefined;
  if (!legacy && (typeof d.requestId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(d.requestId)))
    throw new HttpsError('invalid-argument', 'Некорректный идентификатор создания группы');
  // Only older clients lack an operation ID. Their short window starts at the first creation.
  const identity = legacy ? [p.id, 'legacy', title] : [p.id, 'request', d.requestId];
  const receipt = db.collection('groupCreations').doc(hash(JSON.stringify(identity)));
  const previous = (await tx.get(receipt)).data();
  const fingerprint = hash(title);
  const at = Date.now();
  if (previous && (!legacy || at - previous.at < 10000)) {
    if (previous.fingerprint !== fingerprint)
      throw new HttpsError('invalid-argument', 'У этой операции уже есть другое название группы');
    return previous.group;
  }
  const ref = groups.doc(randomUUID());
  tx.create(ref, {
    id: ref.id,
    title,
    teacher: p.id,
    teacherName: p.name,
    members: [],
    access: [p.id],
  });
  log(tx, p, 'Создана группа', title, ref.id);
  tx.set(receipt, { group: ref.id, fingerprint, at });
  return ref.id;
});
function include(tx, snapshot, p, inviter) {
  const g = snapshot.data();
  requireAccess(!g.archivedAt);
  requireAccess(g.teacher !== p.id && !g.members.some((m) => m.id === p.id));
  const membership = { id: p.id, name: p.name, invitedBy: person(inviter), joinedAt: Date.now() };
  tx.update(snapshot.ref, {
    members: [...g.members, membership],
    access: FieldValue.arrayUnion(p.id),
  });
  return { groups: FieldValue.arrayUnion(g.id), enrolled: true };
}
const hash = (token) => createHash('sha256').update(token).digest('hex');
const transfers = require('./review-export.cjs').create({
  db,
  actor,
  log,
  hash,
  requireAccess,
  active,
});
exports.cardReviewExport = transfers.pull;
// Cloud Scheduler is unavailable in the callable functions' region, europe-north1.
exports.cleanCardReviews = onSchedule({ schedule: 'every 24 hours', region: 'europe-west1' }, () =>
  require('./review-cleanup.cjs').sweep(db),
);
exports.cardReviews = require('./card-reviews.cjs')({
  transfers,
  db,
  actor,
  requireAccess,
  key,
  field,
  log,
  hash,
});
exports.questions = require('./questions.cjs')({
  db,
  transaction,
  requireAccess,
  field,
  key,
  byId,
  hash,
});
const validInvite = (inv) => inv?.status === 'pending' && inv.expires > Date.now();
async function invitationScope(tx, p, d) {
  if (d.role === 'teacher') {
    requireAccess(p.admin && !d.group);
    return null;
  }
  requireAccess(d.role === 'student');
  const group = await managed(tx, p, d.group);
  requireAccess(!group.get('archivedAt'));
  return group;
}
async function findRecipient(email) {
  try {
    return await auth.getUserByEmail(email);
  } catch (e) {
    if (e.code === 'auth/user-not-found') return null;
    throw e;
  }
}
async function createRecipient(email) {
  try {
    return await auth.createUser({ email });
  } catch (e) {
    if (e.code === 'auth/email-already-exists') return auth.getUserByEmail(email);
    throw new HttpsError('invalid-argument', 'Не удалось подготовить аккаунт. Проверьте адрес.');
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
          const { uid, issuerUid, setupHash, awaitingAccount, ...inv } = doc.data();
          return (uid || awaitingAccount) && issuerUid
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
  // Creating a personal link must not create an Auth user or send mail.
  await db.runTransaction(async (tx) => invitationScope(tx, await actor(tx, req), d));
  const user = await findRecipient(email);
  requireAccess(!user?.disabled && user?.uid !== req.auth.uid);
  const token = randomUUID();
  await db.runTransaction(async (tx) => {
    const p = await actor(tx, req),
      g = (await invitationScope(tx, p, d))?.data();
    const old = user ? (await tx.get(profiles.doc(user.uid))).data() : null;
    if (old)
      requireAccess(
        old.status !== 'blocked' && (g ? !g.access.includes(old.id) : !old.teacher && !old.admin),
      );
    const prior = await tx.get(invites.where('email', '==', email));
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
      uid: user?.uid || '',
      awaitingAccount: !user,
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
async function pendingInvitation(tx, token) {
  const snap = await findInvitation(tx, token);
  const inv = snap.data();
  requireAccess(validInvite(inv) && inv.issuerUid && (inv.uid || inv.awaitingAccount === true));
  const issuer = (await tx.get(profiles.doc(inv.issuerUid))).data();
  requireAccess(
    issuer?.status === 'active' &&
      issuer.id === inv.invitedBy.id &&
      (!issuer.inviteCutoff || inv.createdAt > issuer.inviteCutoff),
  );
  const group = await invitationScope(tx, issuer, inv);
  return { snap, inv, issuer, group };
}
// Only a holder of a valid personal link can see the group and the sender.
// Never return the email address, Auth UID, student list or sign-in credentials.
async function invitationEntry(token, data) {
  requireAccess(
    /^(?:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|setup\.[0-9a-f]{64})$/.test(token),
  );
  const preparing = data.action === 'prepare';
  const email = preparing ? field(data.email, 254).toLowerCase() : null;
  const { inv, issuer, group } = await db.runTransaction((tx) => pendingInvitation(tx, token));
  if (preparing) requireAccess(email === inv.email);
  let user = await findRecipient(inv.email);
  requireAccess(!user?.disabled && (!inv.uid || inv.uid === user?.uid));
  if (!preparing) {
    return {
      role: inv.role,
      title: group?.get('title') || '',
      invitedBy: { name: issuer.name, role: person(issuer).role },
      existing: !!user?.emailVerified,
      expires: inv.expires,
    };
  }
  if (!user) user = await createRecipient(email);
  requireAccess(!user.disabled && user.email.toLowerCase() === email);
  // Auth and Firestore cannot share a transaction. Re-check the link after the Auth call.
  return db.runTransaction(async (tx) => {
    const { snap, inv: current } = await pendingInvitation(tx, token);
    requireAccess(current.email === email && (!current.uid || current.uid === user.uid));
    const target = (await tx.get(profiles.doc(user.uid))).data();
    requireAccess(
      target?.status !== 'blocked' &&
        (!target?.inviteCutoff || current.createdAt > target.inviteCutoff),
    );
    if (data.newOnly && (user.emailVerified || target?.status === 'active')) {
      throw new HttpsError('already-exists', 'У вас уже есть аккаунт. Войдите с паролем.');
    }
    const setup = token.startsWith('setup.') ? token.slice(6) : hash('invite-setup:' + token);
    if (!current.setupHash || !current.uid)
      tx.update(snap.ref, { uid: user.uid, awaitingAccount: false, setupHash: hash(setup) });
    return setup;
  });
}
exports.join = onCall(async (req) => {
  const token = field(req.data?.token);
  if (req.data.action === 'describe' || req.data.action === 'prepare')
    return invitationEntry(token, req.data);
  const ref = signed(req);
  const user = await auth.getUser(ref.id);
  requireAccess(!user.disabled && user.emailVerified && user.email === req.auth.token.email);
  return db.runTransaction(async (tx) => {
    const { snap, inv, issuer, group } = await pendingInvitation(tx, token);
    requireAccess((!inv.uid || inv.uid === user.uid) && inv.email === user.email.toLowerCase());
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
      return { invitedBy: person(issuer), title: group?.get('title') || '', role: inv.role };
    }
    let patch;
    if (inv.role === 'teacher') {
      requireAccess(issuer.admin && !p.teacher && !p.admin);
      patch = { teacher: true };
    } else {
      requireAccess(inv.role === 'student');
      patch = include(tx, group, p, issuer);
    }
    tx.set(ref, { ...p, ...patch }, { merge: true });
    tx.update(snap.ref, {
      uid: user.uid,
      awaitingAccount: false,
      status: 'accepted',
      acceptedAt: Date.now(),
      acceptedBy: p.id,
    });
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

// A student may have received links to several groups before registering.
async function receivedInvites(tx, uid, user) {
  const bound = await tx.get(invites.where('uid', '==', uid));
  if (!user.email) return bound.docs;
  const byEmail = await tx.get(invites.where('email', '==', user.email.toLowerCase()));
  return [
    ...bound.docs,
    ...byEmail.docs.filter((doc) => doc.get('awaitingAccount') && !doc.get('uid')),
  ];
}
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
    const received = await receivedInvites(tx, snap.id, u);
    for (const doc of [...sent.docs, ...received])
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
    requireAccess(['enrol', 'remove', 'transfer', 'archive', 'restore'].includes(d.action));
    const group = await managed(tx, p, d.group),
      g = group.data();
    if (d.action === 'archive' || d.action === 'restore') {
      const archive = d.action === 'archive';
      if (!!g.archivedAt === archive) return;
      tx.update(group.ref, { archivedAt: archive ? Date.now() : FieldValue.delete() });
      log(tx, p, archive ? 'Группа завершена' : 'Группа восстановлена', g.title, g.id);
      return;
    }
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
      const pending = await receivedInvites(tx, target.id, u);
      for (const doc of pending)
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
      teacherEpoch: (g.teacherEpoch ?? 0) + 1,
      teacherName: u.name,
    });

    log(tx, p, 'Назначен преподаватель', u.name, g.id);
  });
});
const assignments = require('./assignments.cjs');
exports.writtenWork = require('./written-work.cjs')({
  db,
  transaction,
  requireAccess,
  key,
  hash,
  byId,
});
exports.assignments = transaction(async (tx, p, d) => {
  const snap = await managed(tx, p, d.group);
  requireAccess(snap.data().teacher === p.id && !snap.data().archivedAt);
  await assignments.change(tx, snap, d.items, d.action, key, p.name, d.message, d.draftId);
  return { ok: true };
});
exports.report = transaction(async (tx, p, d) => {
  const group = groups.doc(key(d.group)),
    g = (await tx.get(group)).data();
  requireAccess(g?.members.some((m) => m.id === p.id));
  const assignment = key(d.assignment),
    a = (await tx.get(group.collection('work').doc(assignment))).data();
  // A stale device must reload the assignment before it can replace the aggregate.
  if (!a || (a.revision ?? 0) !== (d.revision ?? 0)) return { stale: true };
  const { count, tasks: requested } = d;
  requireAccess(
    a &&
      Number.isInteger(count) &&
      count >= 0 &&
      count <= a.words.length &&
      Array.isArray(requested) &&
      requested.length <= a.tasks.length &&
      requested.every(
        (n, i) =>
          Number.isInteger(n) && n >= 0 && n < a.tasks.length && (!i || n > requested[i - 1]),
      ),
  );
  const ref = group.collection('scores').doc(assignment + '_' + p.id);
  const old = (await tx.get(ref)).data();
  const member = g.members.find((m) => m.id === p.id);
  const written =
    a.written && old?.written?.joinedAt === (member.joinedAt ?? 0) ? old.written : undefined;
  const tasks = assignments.creditedTasks(a, requested, written);
  if (
    old?.count === count &&
    old.written === written &&
    old.tasks.join() === tasks.join() &&
    old.revision === (a.revision ?? 0) &&
    !old.pending
  )
    return;
  await assignments.completion(tx, group, g, a, {
    count,
    tasks,
    assignment,
    student: p.id,
    written,
  });
  tx.set(ref, {
    ...(written && { written }),
    revision: a.revision ?? 0,
    assignment,
    student: p.id,
    count,
    tasks,
    updatedAt: !old && !count && !tasks.length ? 0 : Date.now(),
  });
});
