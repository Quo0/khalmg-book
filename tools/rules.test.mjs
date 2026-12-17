import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getBytes } from 'firebase/storage';
import fs from 'node:fs';
const env = await initializeTestEnvironment({
  projectId: 'demo-khalmg',
  firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') },
  storage: { rules: fs.readFileSync('storage.rules', 'utf8') },
});
try {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const id of ['teacher', 'student', 'other'])
      await setDoc(doc(db, 'profiles', id), {
        id,
        admin: false,
        enrolled: id !== 'other',
        teacher: id === 'teacher',
      });
    await setDoc(doc(db, 'groups', 'one'), { access: ['teacher', 'student'], teacher: 'teacher' });
  });
  const [teacher, student, other] = ['teacher', 'student', 'other'].map((id) =>
    env.authenticatedContext(id),
  );
  const [t, s, o] = [teacher, student, other].map((ctx) => ctx.firestore());
  const work = 'groups/one/work/x',
    entry = 'users/student/events/a',
    score = 'groups/one/scores/x_student';
  await assertFails(setDoc(doc(s, 'profiles/student'), { teacher: true }));
  await assertFails(setDoc(doc(s, work), { id: 'x', group: 'one' }));
  await assertSucceeds(setDoc(doc(t, work), { words: ['a'], id: 'x', group: 'one' }));
  await assertSucceeds(getDoc(doc(s, work)));
  await assertFails(getDoc(doc(o, work)));
  const event = { id: 'a', at: 10, type: 'put', key: 'note:1', value: 'test' };
  await assertFails(
    setDoc(doc(s, 'users/student/events/bb'), { ...event, id: 'bb', receivedAt: new Date(1) }),
  );
  await assertFails(
    setDoc(doc(s, 'users/student/events/c'), {
      ...event,
      id: 'c',
      receivedAt: serverTimestamp(),
      type: 'review',
      grade: 6,
    }),
  );
  await assertSucceeds(setDoc(doc(s, entry), { ...event, receivedAt: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(s, entry), { ...event, receivedAt: serverTimestamp() }));
  await assertFails(getDoc(doc(t, entry)));
  await assertFails(setDoc(doc(s, entry), { id: 'a', at: 11, type: 'put', key: 'note:1' }));
  const report = { student: 'student', assignment: 'x', count: 1, tasks: [] };
  await assertSucceeds(setDoc(doc(s, score), report));
  await assertSucceeds(getDoc(doc(t, score)));
  await assertFails(getDoc(doc(o, score)));
  await assertFails(setDoc(doc(s, score), { ...report, count: 2 }));
  const path = 'groups/one/test-' + Date.now();
  await assertSucceeds(
    uploadBytes(ref(teacher.storage(), path), new Uint8Array([5]), { contentType: 'audio/mpeg' }),
  );
  await assertSucceeds(getBytes(ref(student.storage(), path)));
  await assertFails(getBytes(ref(other.storage(), path)));
  await assertFails(
    uploadBytes(ref(student.storage(), path + '2'), new Uint8Array([5]), {
      contentType: 'audio/mpeg',
    }),
  );
  console.log('Firestore and Storage access checks passed');
} finally {
  await env.cleanup();
}
