import { createRequire } from 'node:module';
import { createPreview } from './preview.mjs';
import { bootstrapOwner } from './bootstrap-owner.mjs';

const projectId = 'demo-khalmg';
const demoPassword = '123123';
if (
  process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
  process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8088'
)
  throw Error('Запускайте через npm run demo:group на локальных эмуляторах.');
const require = createRequire(new URL('../functions/index.cjs', import.meta.url));
require('firebase-admin/app').initializeApp({ projectId });
const auth = require('firebase-admin/auth').getAuth();
const db = require('firebase-admin/firestore').getFirestore();
const createdAt = Date.now();
const group = 'first';
async function person(id, name) {
  const email = id + '@example.test';
  await auth.createUser({ uid: id, email, password: demoPassword, emailVerified: true });
  const p = {
    name,
    id,
    email,
    teacher: id === 'teacher',
    admin: false,
    local: false,
    createdAt,
    status: 'active',
    groups: [],
  };
  const ref = db.doc('profiles/' + id);
  await ref.set(p);
  return { ref, p };
}
const owner = await person('admin', 'Администратор');
await bootstrapOwner(auth, db, 'admin', owner.p.email);
const teacher = await person('teacher', 'Анна');
await teacher.ref.update({ invitedBy: { id: 'admin', name: owner.p.name, role: 'Администратор' } });
const members = [];
const classroom = db.doc('groups/' + group);
const work = {
  group,
  id: 'words',
  lesson: 1,
  words: ['p1-1-1', 'p1-1-2', 'p1-1-3'],
  direction: 'k',
  tasks: ['Прочитать диалог'],
  deadline: new Date(createdAt + 86400000).toISOString().slice(0, 10),
  title: 'Урок 1 · Первые слова',
};
await classroom.collection('work').doc(work.id).set(work);
for (const [id, name, count] of [
  ['student', 'Мария', 0],
  ['learner', 'Сергей', 2],
  ['pupil', 'Алексей', 3],
]) {
  const user = await person(id, name);
  const invitedBy = { id: 'teacher', name: teacher.p.name, role: 'Преподаватель' };
  await user.ref.update({ invitedBy, enrolled: true, groups: [group] });
  members.push({ id, name, invitedBy, joinedAt: createdAt });
  if (count)
    await classroom
      .collection('scores')
      .doc('words_' + id)
      .set({
        student: id,
        assignment: 'words',
        count,
        tasks: count === 3 ? [0] : [],
        updatedAt: createdAt,
      });
}
await classroom.set({
  id: group,
  title: 'Калмыцкий для начинающих',
  teacher: 'teacher',
  teacherName: teacher.p.name,
  members,
  access: ['teacher', ...members.map((m) => m.id)],
});
const config = {
  emulators: true,
  firebase: { projectId, storageBucket: projectId + '.appspot.com', apiKey: 'demo', appId: 'demo' },
};
createPreview(false, config).listen(4382, '127.0.0.1', () =>
  console.log(
    `http://127.0.0.1:4382/admin · admin@example.test, teacher@example.test, student@example.test · ${demoPassword}`,
  ),
);
