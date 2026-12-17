import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
const require = createRequire(new URL('../functions/index.cjs', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

// Trusted operator only. This file is outside the deployed Functions and Hosting roots.
export async function bootstrapOwner(auth, db, uid, email) {
  if (!uid || !email) throw Error('Нужны UID и проверенный адрес владельца.');
  const user = await auth.getUser(uid);
  if (
    user.disabled ||
    !user.emailVerified ||
    user.email?.toLowerCase() !== email.trim().toLowerCase()
  )
    throw Error('Адрес владельца не совпадает или не подтверждён.');
  const profiles = db.collection('profiles'),
    ref = profiles.doc(uid);
  return db.runTransaction(async (tx) => {
    const admins = await tx.get(profiles.where('admin', '==', true).limit(2));
    if (admins.size && !(admins.size === 1 && admins.docs[0].id === uid))
      throw Error('Администратор уже назначен.');
    const current = (await tx.get(ref)).data();
    if (current?.status === 'blocked') throw Error('Аккаунт заблокирован.');
    if (current?.admin && current.status === 'active') return;
    const profile = {
      id: current?.id || randomUUID(),
      name: current?.name || 'Администратор',
      admin: true,
      teacher: current?.teacher || false,
      local: false,
      email: user.email,
      status: 'active',
      createdAt: current?.createdAt || Date.parse(user.metadata.creationTime),
    };
    tx.set(ref, profile, { merge: true });
    tx.create(db.collection('audit').doc(), {
      actor: { id: profile.id, name: profile.name, role: 'Администратор' },
      action: 'Назначен первый администратор',
      target: profile.name,
      group: '',
      at: Date.now(),
    });
  });
}
if (import.meta.main) {
  const projectId = process.env.GCLOUD_PROJECT;
  if (
    !projectId ||
    !!process.env.FIREBASE_AUTH_EMULATOR_HOST !== !!process.env.FIRESTORE_EMULATOR_HOST
  )
    throw Error('Проверьте проект и окружение.');
  const app = initializeApp({ projectId });
  const db = getFirestore(app);
  try {
    await bootstrapOwner(getAuth(app), db, process.env.KB_OWNER_UID, process.env.KB_OWNER_EMAIL);
    console.log('Права первого администратора проверены в проекте ' + projectId);
  } finally {
    await db.terminate();
  }
}
