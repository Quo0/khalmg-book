const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { setGlobalOptions } = require('firebase-functions/v2');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { randomUUID, createHash } = require('node:crypto');
setGlobalOptions({
  ...require('./region.json'),
  serviceAccount: `khalmg-runtime@${process.env.GCLOUD_PROJECT}.iam.gserviceaccount.com`,
  minInstances: 0,
  maxInstances: 1,
  concurrency: 10,
  timeoutSeconds: 30,
});
initializeApp();
const db = getFirestore(),
  auth = getAuth();
const requireAccess = (condition) => {
  if (!condition) throw new HttpsError('permission-denied', 'Нет доступа или приглашение истекло');
};
const field = (v, max = 100) => {
  if (typeof v !== 'string' || !v.trim() || v.length > max)
    throw new HttpsError('invalid-argument', 'Проверьте поля');
  return v.trim();
};
const profile = (uid) => db.collection('profiles').doc(uid);
const group = (id) => db.collection('groups').doc(field(id));
const inviteRef = (value) =>
  db.collection('invites').doc(createHash('sha256').update(value).digest('hex'));
function endpoint(action) {
  return onCall(async (req) => {
    requireAccess(req.auth?.uid);
    const p = (await profile(req.auth.uid).get()).data();
    requireAccess(p);
    return action(p, req.data, req.auth.uid);
  });
}
exports.registerProfile = onCall(async (req) => {
  requireAccess(req.auth?.uid);
  const ref = profile(req.auth.uid);
  return db.runTransaction(async (tx) => {
    const old = (await tx.get(ref)).data();
    if (old) return old;
    const user = {
      id: randomUUID(),
      name: 'Ученик ' + randomUUID().slice(0, 4),
      admin: false,
      teacher: false,
      local: false,
      groups: [],
    };
    tx.create(ref, user);
    return user;
  });
});
exports.createGroup = endpoint(async (p, d) => {
  requireAccess(p.admin || p.teacher);
  const id = randomUUID();
  await group(id).create({ id, title: field(d.title), teacher: p.id, members: [], access: [p.id] });
  return id;
});
exports.invite = endpoint(async (p, d) => {
  const g = (await group(d.group).get()).data();
  requireAccess(g && g.teacher === p.id);
  const token = randomUUID();
  await inviteRef(token).create({ group: g.id, expires: Date.now() + 86400000 });
  return token;
});
function include(tx, ref, g, p) {
  if (!g.members.some((m) => m.id === p.id)) {
    tx.update(ref, {
      members: [...g.members, { id: p.id, name: p.name }],
      access: [...new Set([...g.access, p.id])],
    });
  }
}
exports.join = endpoint(async (p, d, uid) => {
  const ref = inviteRef(field(d.token));
  await db.runTransaction(async (tx) => {
    const inv = (await tx.get(ref)).data();
    requireAccess(inv && inv.expires > Date.now());
    const r = group(inv.group),
      g = (await tx.get(r)).data();
    requireAccess(g);
    include(tx, r, g, p);
    tx.update(profile(uid), { enrolled: true });
    tx.delete(ref);
  });
});
exports.addMember = endpoint(async (p, d) => {
  requireAccess(p.admin);
  const name = field(d.name),
    email = field(d.email, 255);
  const target = d.group ? group(d.group) : null;
  if (target) requireAccess((await target.get()).exists);
  let u;
  try {
    u = await auth.getUserByEmail(email);
    if (!u.emailVerified) {
      throw new HttpsError(
        'failed-precondition',
        'Владелец существующей учётной записи должен подтвердить почту в настройках.',
      );
    }
  } catch (e) {
    if (e.code !== 'auth/user-not-found') throw e;
    u = await auth.createUser({ email, displayName: name });
  }
  await db.runTransaction(async (tx) => {
    const r = profile(u.uid),
      old = (await tx.get(r)).data();
    const next = {
      id: old?.id ?? randomUUID(),
      name,
      local: false,
      enrolled: !!target || !!old?.enrolled,
      admin: old?.admin ?? false,
      teacher: old?.teacher || d.teacher === true,
    };
    if (target) {
      const g = (await tx.get(target)).data();
      requireAccess(g);
      include(tx, target, g, next);
    }
    tx.set(r, next);
  });
});
