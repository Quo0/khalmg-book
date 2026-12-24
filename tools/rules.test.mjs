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
    for (const id of ['teacher', 'student', 'other', 'blocked', 'admin'])
      await setDoc(doc(db, 'profiles', id), {
        id,
        name: id + ' name',
        admin: id === 'admin',
        status: id === 'blocked' ? 'blocked' : 'active',
        enrolled: id !== 'other',
        teacher: id === 'teacher',
      });
    await setDoc(doc(db, 'groups', 'one'), {
      access: ['teacher', 'student', 'blocked'],
      teacher: 'teacher',
    });
  });
  const [teacher, student, other, blocked, admin] = [
    'teacher',
    'student',
    'other',
    'blocked',
    'admin',
  ].map((id) => env.authenticatedContext(id, { email_verified: true, auth_time: 1700000000 }));
  const [t, s, o] = [teacher, student, other].map((ctx) => ctx.firestore());
  for (const client of [t, s, o, admin.firestore()]) {
    for (const path of [
      'cardReviews/a',
      'cardChecks/teacher',
      'cardReviewOps/o',
      'cardReviewGrants/g',
      'questions/q',
      'questions/q/messages/m',
      'questionDeliveries/d',
      'writtenWork/submission',
      'writtenWork/submission/clips/voice',
      'groupCreations/d',
    ]) {
      await assertFails(getDoc(doc(client, path)));
      await assertFails(setDoc(doc(client, path), { text: 'hidden' }));
    }
  }
  const work = 'groups/one/work/x',
    entry = 'users/student/events/a',
    score = 'groups/one/scores/x_student';
  await assertFails(setDoc(doc(s, 'profiles/student'), { teacher: true }));
  await assertFails(setDoc(doc(s, work), { id: 'x', group: 'one' }));
  await assertFails(setDoc(doc(t, work), { words: ['a'], id: 'x', group: 'one' }));
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), work), { words: ['a'], id: 'x', group: 'one' }),
  );
  await assertFails(setDoc(doc(t, work), { words: [], id: 'x', group: 'one' }));
  const trash = 'groups/one/workTrash/x';
  await assertFails(getDoc(doc(s, trash)));
  await assertSucceeds(getDoc(doc(t, trash)));
  await assertFails(setDoc(doc(t, trash), {}));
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
  await assertFails(setDoc(doc(s, score), report));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), score), report));
  await assertFails(getDoc(doc(blocked.firestore(), work)));
  await assertFails(getDoc(doc(admin.firestore(), entry)));
  await assertSucceeds(getDoc(doc(admin.firestore(), work)));
  await assertFails(
    getDoc(doc(env.authenticatedContext('student', { email_verified: false }).firestore(), work)),
  );
  await assertFails(getDoc(doc(s, 'invites/secret')));
  await assertFails(getDoc(doc(s, 'audit/one')));
  await assertSucceeds(getDoc(doc(t, score)));
  await assertFails(getDoc(doc(o, score)));
  await assertFails(setDoc(doc(s, score), { ...report, count: 2 }));
  const path = 'groups/one/test-' + Date.now();
  await assertSucceeds(
    uploadBytes(ref(teacher.storage(), path), new Uint8Array([5]), { contentType: 'audio/mpeg' }),
  );
  await assertSucceeds(getBytes(ref(student.storage(), path)));
  await assertFails(getBytes(ref(other.storage(), path)));
  await assertFails(getBytes(ref(blocked.storage(), path)));
  await assertSucceeds(getBytes(ref(admin.storage(), path)));
  await assertFails(
    uploadBytes(ref(student.storage(), path + '2'), new Uint8Array([5]), {
      contentType: 'audio/mpeg',
    }),
  );
  // Only the assigned teacher can sign a pronunciation, even for an administrator.
  const word = 'p1-1-1';
  const pronunciation = 'groups/one/wordAudio/' + word;
  const take = {
    author: 'teacher',
    name: 'teacher name',
    id: crypto.randomUUID(),
    publishedAt: serverTimestamp(),
  };
  await assertFails(setDoc(doc(s, pronunciation), take));
  await assertFails(setDoc(doc(t, pronunciation), { ...take, name: 'Чужое имя' }));
  await assertFails(setDoc(doc(t, pronunciation), { ...take, author: 'other' }));
  await assertFails(setDoc(doc(t, 'groups/one/wordAudio/custom'), take));
  await assertFails(
    setDoc(doc(admin.firestore(), pronunciation), {
      ...take,
      author: 'admin',
      name: 'admin name',
    }),
  );
  await assertSucceeds(setDoc(doc(t, pronunciation), take));
  await assertSucceeds(getDoc(doc(s, pronunciation)));
  await assertFails(getDoc(doc(o, pronunciation)));
  await assertFails(getDoc(doc(blocked.firestore(), pronunciation)));
  await assertFails(setDoc(doc(s, pronunciation), { ...take, id: crypto.randomUUID() }));
  await assertSucceeds(setDoc(doc(t, pronunciation), { ...take, id: crypto.randomUUID() }));
  const sound = 'wordAudio/one/' + word + '/teacher/' + take.id;
  const upload = (ctx, type = 'audio/mpeg') =>
    uploadBytes(ref(ctx.storage(), sound), new Uint8Array([5]), { contentType: type });
  await assertFails(upload(student));
  await assertFails(upload(admin));
  await assertFails(upload(teacher, 'image/png'));
  await assertSucceeds(upload(teacher));
  await assertFails(upload(teacher));
  await assertSucceeds(getBytes(ref(student.storage(), sound)));
  await assertFails(getBytes(ref(other.storage(), sound)));
  await assertFails(getBytes(ref(blocked.storage(), sound)));
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), 'groups/one'), { archivedAt: Date.now() }, { merge: true }),
  );
  await assertSucceeds(getDoc(doc(s, work)));
  await assertSucceeds(getDoc(doc(t, score)));
  await assertSucceeds(getBytes(ref(student.storage(), sound)));
  await assertFails(setDoc(doc(t, work), { id: 'x', group: 'one' }));
  await assertFails(setDoc(doc(t, pronunciation), { ...take, id: crypto.randomUUID() }));
  await assertFails(
    setDoc(doc(t, 'groups/one/materials/x'), {
      group: 'one',
      id: 'x',
      path: '',
      url: 'https://example.test/',
    }),
  );
  for (const key of [
    path + '-archive',
    'wordAudio/one/' + word + '/teacher/' + crypto.randomUUID(),
  ]) {
    await assertFails(
      uploadBytes(ref(teacher.storage(), key), new Uint8Array([5]), { contentType: 'audio/mpeg' }),
    );
  }
  const preview = 'bookAudio/p1-1-1/preview';
  const attachment = 'reviewMedia/preview/content';
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'profiles/other'), {
      id: 'other',
      status: 'active',
      admin: false,
      teacher: true,
    });
    await setDoc(doc(ctx.firestore(), 'cardReviews/preview'), {
      status: 'pending',
      author: 'teacher',
      kind: 'audio',
      card: { id: 'p1-1-1' },
      mediaIds: ['content'],
    });
    for (const path of [preview, attachment])
      await uploadBytes(ref(ctx.storage(), path), new Uint8Array([5]), {
        contentType: 'audio/mpeg',
      });
  });
  for (const path of [preview, attachment]) {
    await assertFails(getBytes(ref(student.storage(), path)));
    await assertFails(getBytes(ref(other.storage(), path)));
    await assertSucceeds(getBytes(ref(teacher.storage(), path)));
    await assertSucceeds(getBytes(ref(admin.storage(), path)));
    await assertFails(uploadBytes(ref(admin.storage(), path), new Uint8Array([8])));
  }
  await assertFails(setDoc(doc(t, 'bookAudio/p1-1-1'), { id: 'preview' }));
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), 'bookAudio/p1-1-1'), { id: 'preview' }),
  );
  await assertFails(getBytes(ref(other.storage(), preview)));
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), 'cardReviews/preview'), { status: 'published' }, { merge: true }),
  );
  await assertSucceeds(getBytes(ref(other.storage(), preview)));
  await assertSucceeds(getBytes(ref(student.storage(), preview)));
  await assertFails(getBytes(ref(blocked.storage(), preview)));
  await assertFails(getBytes(ref(student.storage(), attachment)));
  console.log('Firestore and Storage access checks passed');
} finally {
  await env.clearFirestore();
  await env.cleanup();
}
