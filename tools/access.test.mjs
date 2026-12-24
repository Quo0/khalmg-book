import { bootstrapOwner } from './bootstrap-owner.mjs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import deployment from '../functions/region.json' with { type: 'json' };

const projectId = 'demo-khalmg';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8088';
process.env.FIREBASE_STORAGE_EMULATOR_HOST = '127.0.0.1:9199';
const require = createRequire(new URL('../functions/index.cjs', import.meta.url));
require('firebase-admin/app').initializeApp({ projectId });
const auth = require('firebase-admin/auth').getAuth();
const db = require('firebase-admin/firestore').getFirestore();
const password = randomUUID();
async function login(email) {
  const res = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  const result = await res.json();
  assert.ok(result.idToken);
  return result.idToken;
}
async function account(role, verified = true) {
  const email = randomUUID() + '@example.test';
  const user = await auth.createUser({ email, emailVerified: verified, password });
  const profile = {
    id: randomUUID(),
    email,
    name: role,
    status: 'active',
    admin: role === 'admin',
    teacher: role === 'teacher',
    groups: [],
  };
  const ref = db.doc('profiles/' + user.uid);
  if (role !== 'stranger') await ref.set(profile);
  return { ...profile, ref, token: await login(email) };
}
async function invoke(user, name, data) {
  const res = await fetch(
    'http://127.0.0.1:5001/' + projectId + '/' + deployment.region + '/' + name,
    {
      method: 'POST',
      headers: {
        ...(user && { Authorization: 'Bearer ' + user.token }),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data }),
    },
  );
  const json = await res.json();
  if (!res.ok) throw Error(json.error?.status || res.statusText);
  return json.result;
}
const denied = (promise) => assert.rejects(promise, /PERMISSION_DENIED/);
async function checkTeacherPreview(a, b, student, admin) {
  const call = (u, d) => invoke(u, 'cardReviews', d);
  const check = { action: 'check', word: 'p1-1-1', checked: true };
  const coverage = (u, all = false) => call(u, { action: 'coverage', admin: all });
  await denied(call(student, check));
  await denied(coverage(student));
  await denied(coverage(a, true));
  await call(a, check);
  await call(a, check);
  await assert.rejects(call(a, { ...check, word: 'p1-1-39' }), /INVALID_ARGUMENT/);
  assert.deepEqual(await coverage(a), [check.word]);
  assert.deepEqual(await coverage(b), []);
  await call(b, check);
  assert.deepEqual(await coverage(admin, true), [check.word]);
  await call(a, { ...check, checked: false });
  assert.deepEqual(await coverage(a), []);
  assert.deepEqual(await coverage(admin, true), [check.word]);
  await call(b, { ...check, checked: false });
  const context = 'Пункт 1 · Найдите слово';
  const draft = {
    action: 'create',
    category: 'Ошибка в упражнении',
    context,
    card: { id: 'exercise-2' },
    text: 'Уточнить задание',
    suggestion: 'Переведите слово',
    requestId: randomUUID(),
    allowDirectClose: false,
  };
  await assert.rejects(call(a, { ...draft, context: '' }), /INVALID_ARGUMENT/);
  await assert.rejects(call(a, { ...draft, category: 'Озвучка' }), /INVALID_ARGUMENT/);
  const id = await call(a, draft);
  const approve = { id, requestId: randomUUID(), action: 'change', version: 1, status: 'approved' };
  await denied(call(a, approve));
  await call(admin, approve);
  const item = (await call(a, { action: 'list' })).find((x) => x.id === id);
  assert.equal(item.card.lesson, 2);
  assert.equal(item.status, 'approved');
  assert.equal(item.context, context);
  assert.equal(item.suggestion, draft.suggestion);
  assert.equal(item.deleteAfter, null);
  await assert.rejects(
    call(admin, {
      ...approve,
      requestId: randomUUID(),
      version: 2,
      text: 'Исправлено',
      status: 'fixed',
    }),
    /INVALID_ARGUMENT/,
  );
  await call(admin, {
    ...approve,
    requestId: randomUUID(),
    version: 2,
    text: 'Выпущено',
    status: 'ready',
  });
  await db.doc('cardReviews/' + id).delete();
  console.log('Проверка материалов, границы доступа и утверждение общей правки · OK');
}
async function checkPrivateReviews(a, b, student, admin) {
  const call = (u, d) => invoke(u, 'cardReviews', d);
  const card = {
    edition: 'pkkya-1',
    id: 'p1-1-1',
    page: 24,
    word: 'эн',
    translation: 'это',
    keys: ['c52'],
    frame: 0,
    version: 'v1',
  };
  const draft = {
    requestId: randomUUID(),
    action: 'create',
    card,
    text: 'Комментарий',
    category: 'Картинка',
  };
  await assert.rejects(call(student, draft), /PERMISSION_DENIED/);
  await assert.rejects(call(b, { action: 'list', admin: true }), /PERMISSION_DENIED/);
  await assert.rejects(call(a, { ...draft, category: 'Озвучка' }), /INVALID_ARGUMENT/);
  const id = await call(a, draft);
  assert.equal(await call(a, draft), id);
  await assert.rejects(call(a, { ...draft, text: 'Изменённый текст' }), /FAILED_PRECONDITION/);
  assert.equal((await call(b, { action: 'list' })).length, 0);
  const change = {
    id,
    action: 'change',
    requestId: randomUUID(),
    version: 1,
    status: 'question',
    text: 'Что заменить?',
  };
  await assert.rejects(call(a, change), /PERMISSION_DENIED/);
  await assert.rejects(call(b, { action: 'read', id, version: 1 }), /PERMISSION_DENIED/);
  await call(admin, change);
  await assert.rejects(call(admin, { ...change, requestId: randomUUID() }), /FAILED_PRECONDITION/);
  const reply = { ...change, requestId: randomUUID(), version: 2, status: 'new', text: 'Подпись' };
  await assert.rejects(call(b, reply), /PERMISSION_DENIED/);
  await call(a, reply);
  const grant = {
    action: 'grant',
    items: [{ id, version: 3, text: 'Выбранное замечание', files: [] }],
  };
  await assert.rejects(call(a, grant), /PERMISSION_DENIED/);
  const access = await call(admin, grant);
  const token = access.token.split('.')[1];
  const pull = (d) => invoke(null, 'cardReviewExport', { ...d, token });
  assert.equal((await pull({ action: 'list' })).length, 1);
  await assert.rejects(pull({ action: 'show', id: randomUUID() }), /PERMISSION_DENIED/);
  await assert.rejects(pull({ action: 'change', id }), /PERMISSION_DENIED/);
  await admin.ref.update({ admin: false });
  await assert.rejects(pull({ action: 'show', id }), /PERMISSION_DENIED/);
  await admin.ref.update({ admin: true });
  await call(admin, { action: 'revoke', id: access.id });
  await assert.rejects(pull({ action: 'list' }), /PERMISSION_DENIED/);
  const decide = (status, version, text = '') => ({
    ...change,
    status,
    version,
    text,
    requestId: randomUUID(),
  });
  await denied(call(a, decide('closed', 3)));
  await assert.rejects(call(admin, decide('fixed', 3)), /INVALID_ARGUMENT/);
  await call(admin, decide('fixed', 3, 'Исправлено в выпуске 7'));
  const mine = async () => (await call(a, { action: 'list' })).find((t) => t.id === id);
  const done = await mine();
  assert.equal(done.status, 'fixed');
  assert.equal(done.deleteAfter, done.updated + 30 * 86400000);
  assert.equal(done.unread, true);
  await assert.rejects(call(admin, decide('closed', 4)), /INVALID_ARGUMENT/);
  await call(admin, decide('working', 4));
  assert.equal((await mine()).deleteAfter, null);
  await assert.rejects(call(admin, decide('declined', 5)), /INVALID_ARGUMENT/);
  await call(admin, decide('declined', 5, 'Так написано в оригинале'));
  assert.equal((await mine()).status, 'declined');
  await call(admin, decide('working', 6));
  await call(admin, decide('closed', 7));
  assert.equal((await mine()).status, 'closed');
  await denied(call(a, decide('working', 8)));
  await checkExpiry(id);
  await checkConfirmation(call, draft, a, b, admin);
  console.log('Замечания, ограничение прав, конфликт версий и отзыв доступа проверены');
}

async function checkConfirmation(call, draft, author, other, admin) {
  const create = (allowDirectClose) =>
    call(author, {
      ...draft,
      requestId: randomUUID(),
      allowDirectClose,
    });
  await assert.rejects(create('false'), /INVALID_ARGUMENT/);
  for (const resolution of ['fixed', 'closed', 'declined']) {
    const id = await create(false);
    const change = (status, version, text = '', extra = {}) => ({
      action: 'change',
      requestId: randomUUID(),
      id,
      status,
      version,
      text,
      ...extra,
    });
    const mine = async () => (await call(author, { action: 'list' })).find((t) => t.id === id);
    assert.equal((await mine()).allowDirectClose, false);
    await assert.rejects(
      call(admin, change(resolution, 1, 'Пропустить проверку', { allowDirectClose: true })),
      /INVALID_ARGUMENT/,
    );
    await assert.rejects(
      call(admin, change('ready', 1, 'Текст', { resolution: 'published' })),
      /INVALID_ARGUMENT/,
    );
    await assert.rejects(call(admin, change('ready', 1, '', { resolution })), /INVALID_ARGUMENT/);
    await call(admin, change('ready', 1, 'Предлагаю решение', { resolution }));
    const waiting = await mine();
    assert.equal(waiting.status, 'ready');
    assert.equal(waiting.deleteAfter, null);
    assert.equal(waiting.history.at(-1).resolution, resolution);
    assert.equal(waiting.unread, true);
    const confirm = change('confirm', 2);
    await denied(call(admin, confirm));
    await denied(call(other, confirm));
    await assert.rejects(call(admin, change('closed', 2)), /INVALID_ARGUMENT/);
    await assert.rejects(call(author, change('revision', 2)), /INVALID_ARGUMENT/);
    await call(author, change('revision', 2, 'Подпись всё ещё неверна'));
    assert.equal((await mine()).status, 'revision');
    await assert.rejects(call(admin, change('fixed', 3, 'Решено')), /INVALID_ARGUMENT/);
    await call(admin, change('ready', 3, 'Повторное решение', { resolution }));
    await assert.rejects(call(author, confirm), /FAILED_PRECONDITION/);
    const accept = change('confirm', 4);
    assert.equal(await call(author, accept), id);
    assert.equal(await call(author, accept), id);
    const final = await mine();
    assert.equal(final.status, resolution);
    assert.equal(final.version, 5);
    assert.equal(final.deleteAfter, final.updated + 30 * 86400000);
    assert.equal(final.unread, false);
    assert.equal(final.history.at(-1).confirmed, true);
    await call(admin, change('working', 5));
    assert.equal((await mine()).deleteAfter, null);
    await assert.rejects(call(admin, change('closed', 6)), /INVALID_ARGUMENT/);
    await call(admin, change('ready', 6, 'Проверим ещё раз', { resolution }));
    await call(admin, change('working', 7));
    await assert.rejects(call(author, change('confirm', 7)), /FAILED_PRECONDITION/);
    await assert.rejects(call(author, change('confirm', 8)), /INVALID_ARGUMENT/);
    assert.equal((await mine()).status, 'working');
    await db.doc('cardReviews/' + id).delete();
  }
  // Older requests allowed immediate closure. Their pending review can now be accepted, too.
  const legacy = await call(author, { ...draft, requestId: randomUUID() });
  const ref = db.doc('cardReviews/' + legacy);
  const data = (await ref.get()).data();
  assert.equal(data.allowDirectClose, true);
  delete data.allowDirectClose;
  await ref.set({
    ...data,
    status: 'ready',
    history: [...data.history, { status: 'ready', text: 'Готово', files: [] }],
  });
  await call(author, {
    action: 'change',
    requestId: randomUUID(),
    id: legacy,
    version: 1,
    status: 'confirm',
  });
  assert.equal((await ref.get()).get('status'), 'fixed');
  await ref.delete();
  console.log(
    'Автор подтверждает решение или возвращает на доработку. Обход подтверждения запрещён',
  );
}

async function checkExpiry(id) {
  const { expireReviews } = await import('../functions/review-cleanup.cjs');
  const ref = db.doc('cardReviews/' + id);
  const closed = (await ref.get()).data();
  const now = closed.updated + 30 * 86400000;
  const reviews = db.collection('cardReviews');
  const open = reviews.doc(randomUUID());
  const sound = reviews.doc(randomUUID());
  const active = reviews.doc(randomUUID());
  await open.set({ ...closed, id: open.id, status: 'working', audioId: sound.id });
  await sound.set({ ...closed, id: sound.id, kind: 'audio', status: 'replaced' });
  await active.set({ ...closed, id: active.id, kind: 'audio', status: 'published' });
  const store = require('firebase-admin/storage')
    .getStorage()
    .bucket(projectId + '.appspot.com');
  assert(process.env.FIREBASE_STORAGE_EMULATOR_HOST);
  const attachment = store.file('reviewMedia/' + id + '/' + randomUUID());
  await attachment.save('fixture');
  await ref.update({ mediaIds: [attachment.name.split('/').at(-1)] });
  await expireReviews(db, store, now - 1);
  assert((await ref.get()).exists);
  assert((await attachment.exists())[0]);
  await expireReviews(db, store, now);
  assert(!(await ref.get()).exists);
  assert(!(await attachment.exists())[0]);
  assert((await open.get()).exists);
  assert((await active.get()).exists);
  assert((await sound.get()).exists);
  await open.delete();
  await expireReviews(db, store, now);
  assert(!(await sound.get()).exists);
  await active.delete();
}

async function checkGroupCreation(a, b, student, admin) {
  const title = 'Параллельное создание';
  const requestId = randomUUID();
  const submit = (user, data) => invoke(user, 'createGroup', data);
  const send = () => submit(a, { title, requestId });
  const ids = await Promise.all(Array.from({ length: 10 }, send));
  assert.equal(new Set(ids).size, 1);
  const [id] = ids;
  assert.equal(await submit(a, { title: '  ' + title + ' ', requestId }), id);
  await assert.rejects(submit(a, { title: 'Другое', requestId }), /INVALID_ARGUMENT/);
  await assert.rejects(submit(a, { title, requestId: '' }), /INVALID_ARGUMENT/);
  await denied(submit(student, { title, requestId }));
  assert.equal((await db.collection('groups').where('title', '==', title).get()).size, 1);
  const audit = await db.collection('audit').where('group', '==', id).get();
  assert.equal(audit.size, 1);
  assert.equal(audit.docs[0].get('action'), 'Создана группа');
  assert.notEqual(await submit(b, { title, requestId }), id);
  assert.notEqual(await submit(a, { title, requestId: randomUUID() }), id);
  const adminId = await submit(admin, { title, requestId });
  assert.notEqual(adminId, id);
  assert.equal(await submit(admin, { title, requestId }), adminId);
  const legacy = () => submit(a, { title: 'Старая версия' });
  const [first, second] = await Promise.all([legacy(), legacy()]);
  assert.equal(first, second);
  const receipts = await db.collection('groupCreations').where('group', '==', first).get();
  assert.equal(receipts.size, 1);
  await receipts.docs[0].ref.update({ at: Date.now() - 11000 });
  assert.notEqual(await legacy(), first);
  console.log('Concurrent group creation, replay, permissions and legacy clients OK');
}
async function checkWrittenWork(admin) {
  const teacher = await account('teacher'),
    next = await account('teacher');
  const student = await account('student'),
    other = await account('student');
  const group = await invoke(teacher, 'createGroup', { title: 'Письменная работа' });
  const doc = db.doc('groups/' + group);
  await join(student, await invite(teacher, student, group));
  await join(other, await invite(teacher, other, group));
  const member = async (id) => (await doc.get()).get('members').find((m) => m.id === id);
  const assignment = randomUUID(),
    taskIds = ['one', 'two', 'three', 'four'];
  const target = {
    group,
    assignment,
    revision: 1,
    teacher: teacher.id,
    teacherEpoch: 0,
    student: student.id,
    joinedAt: (await member(student.id)).joinedAt,
  };
  const item = {
    id: assignment,
    group,
    title: 'Мой день',
    lesson: 1,
    words: [],
    direction: 'k',
    tasks: ['Читать', 'А', 'А', 'В', 'Г'],
    taskIds: ['check', ...taskIds],
    written: { instruction: 'Переведите', taskIds },
    deadline: '2099-01-01',
  };
  const manage = (action, work) => invoke(teacher, 'assignments', { group, action, items: [work] });
  const spoken = {
    ...item,
    id: randomUUID(),
    tasks: ['Прочитайте'],
    taskIds: ['voice'],
    written: { instruction: '', taskIds: ['voice'] },
    sections: [{ id: 'part', title: 'Диалог', blocks: [{ id: 'voice', kind: 'audio' }] }],
  };
  for (const invalid of [
    { ...spoken, written: null },
    { ...spoken, sections: [] },
    { ...spoken, sections: [...spoken.sections, ...spoken.sections] },
    { ...spoken, sections: [{ ...spoken.sections[0], title: ' ' }] },
    {
      ...spoken,
      sections: [{ ...spoken.sections[0], blocks: [{ id: 'foreign', kind: 'audio' }] }],
    },
    {
      ...spoken,
      sections: [{ ...spoken.sections[0], blocks: [{ id: 'voice', kind: 'unknown' }] }],
    },
  ])
    await assert.rejects(manage('publish', invalid), /INVALID_ARGUMENT/);
  await manage('publish', spoken);
  await assert.rejects(
    manage('edit', {
      ...spoken,
      revision: 1,
      sections: [{ ...spoken.sections[0], blocks: [{ id: 'voice', kind: 'written' }] }],
    }),
    /FAILED_PRECONDITION/,
  );
  await invoke(student, 'report', {
    group,
    assignment: spoken.id,
    revision: 1,
    count: 0,
    tasks: [0],
  });
  assert.deepEqual(
    (
      await doc
        .collection('scores')
        .doc(spoken.id + '_' + student.id)
        .get()
    ).get('tasks'),
    [],
  );
  const voice = {
    ...target,
    assignment: spoken.id,
    action: 'submit',
    requestId: randomUUID(),
    lines: [],
  };
  for (const invalid of [
    { lines: [{ taskId: 'voice', text: 'текст' }] },
    { clips: [{ taskId: 'voice', type: 'audio/webm', data: 'not-a-clip' }] },
    { clips: [{ taskId: 'voice', type: 'audio/mp4', data: 'a'.repeat(699056) }] },
    { clips: [{ taskId: 'voice', type: 'text/html', data: 'a'.repeat(40) }] },
  ])
    await assert.rejects(
      invoke(student, 'writtenWork', { ...voice, ...invalid }),
      /INVALID_ARGUMENT/,
    );
  await manage('recall', { ...spoken, revision: 1 });
  const kept = (
    await db
      .doc('users/' + teacher.id)
      .collection('events')
      .get()
  ).docs.find((d) => d.get('key').startsWith('draft:'));
  const recovered = JSON.parse(kept.get('value'));
  assert.notEqual(recovered.sections[0].id, 'part');
  assert.deepEqual(recovered.sections[0].blocks, [{ id: recovered.taskIds[0], kind: 'audio' }]);
  assert.deepEqual(recovered.taskIds, recovered.written.taskIds);
  await manage('publish', item);
  const ref = doc.collection('work').doc(assignment),
    score = doc.collection('scores').doc(assignment + '_' + student.id);
  const work = (p, data) => invoke(p, 'writtenWork', data);
  const read = { ...target, action: 'get' };
  const lines = taskIds.map((taskId) => ({ taskId, text: 'ә ө ү һ җ ң ' + taskId }));
  const submit = { ...target, action: 'submit', lines, requestId: randomUUID() };
  const comment = {
    ...target,
    action: 'comment',
    lines: [{ taskId: 'two', text: 'Личный отзыв' }],
    requestId: randomUUID(),
  };
  await denied(work(other, submit));
  await denied(work(teacher, submit));
  await denied(work(student, comment));
  await assert.rejects(work(teacher, comment), /FAILED_PRECONDITION/);
  for (const invalid of [
    [],
    lines.slice(1),
    [...lines.slice(1), lines[1]],
    [{ taskId: 'check', text: 'да' }, ...lines.slice(1)],
    [{ taskId: 'one', text: '  ' }, ...lines.slice(1)],
  ])
    await assert.rejects(work(student, { ...submit, lines: invalid }), /INVALID_ARGUMENT/);
  const report = { group, assignment, count: 0, revision: 1 };
  await invoke(student, 'report', { ...report, tasks: [0, 1, 2, 3, 4] });
  assert.deepEqual((await score.get()).get('tasks'), [0]);
  const sent = await work(student, submit);
  assert.deepEqual(sent.answers, lines);
  assert.deepEqual(await work(student, submit), sent);
  assert.deepEqual((await score.get()).get('tasks'), [0, 1, 2, 3, 4]);
  await assert.rejects(work(student, { ...submit, requestId: randomUUID() }), /ALREADY_EXISTS/);
  await assert.rejects(work(student, { ...submit, lines: lines.toReversed() }), /ALREADY_EXISTS/);
  await invoke(student, 'report', { ...report, tasks: [] });
  assert.deepEqual((await score.get()).get('tasks'), [1, 2, 3, 4]);
  assert.deepEqual(await work(teacher, read), sent);
  for (const who of [other, admin, next]) await denied(work(who, read));
  await denied(work(other, comment));
  await assert.rejects(
    work(teacher, { ...comment, lines: [{ taskId: 'check', text: 'Нет' }] }),
    /INVALID_ARGUMENT/,
  );
  const reviewed = await work(teacher, comment);
  assert.deepEqual(await work(teacher, comment), reviewed);
  assert.deepEqual((await work(student, read)).comments, comment.lines);
  await invoke(student, 'report', { ...report, tasks: [0] });
  assert.equal((await score.get()).get('written.commentedAt'), reviewed.commentedAt);
  for (const r of [ref, score])
    assert.doesNotMatch(JSON.stringify((await r.get()).data()), /Личный отзыв|ә ө ү/);
  await manage('edit', { ...item, revision: 1, taskIds: ['check', 'two', 'one', 'three', 'four'] });
  assert.deepEqual((await work(student, read)).answers, lines);
  await assert.rejects(work(teacher, comment), /ABORTED/);
  await manage('delete', { ...item, revision: 2 });
  await denied(work(student, read));
  await manage('restore', { ...item, revision: 3 });
  assert.deepEqual((await work(teacher, read)).comments, comment.lines);
  await student.ref.update({ status: 'blocked' });
  await denied(work(student, read));
  await student.ref.update({ status: 'active' });
  await adminAction(admin, { action: 'transfer', group, id: next.id });
  await denied(work(teacher, read));
  await denied(work(next, { ...read, teacher: next.id, teacherEpoch: 1 }));
  assert.deepEqual(await work(student, read), { ...reviewed, submitId: submit.requestId });
  await adminAction(admin, { action: 'transfer', group, id: teacher.id });
  await denied(work(teacher, { ...read, teacherEpoch: 2 }));
  await adminAction(teacher, { action: 'remove', group, id: student.id });
  await denied(work(student, read));
  await join(student, await invite(teacher, student, group));
  await denied(work(student, read));
  assert.equal(
    await work(student, { ...read, joinedAt: (await member(student.id)).joinedAt }),
    null,
  );
  await invoke(student, 'report', { ...report, revision: 4, tasks: [1, 2, 3, 4] });
  assert.deepEqual((await score.get()).get('tasks'), []);
  console.log('Written assignments, credit, retries and private feedback OK');
}
const ref = (token) => db.doc('invites/' + createHash('sha256').update(token).digest('hex'));
const join = (p, token) => invoke(p, 'join', { token });
const prepare = (token, email) => invoke(null, 'join', { action: 'prepare', token, email });
const adminAction = (p, data) => invoke(p, 'addMember', data);
const invite = (p, target, group = '') =>
  invoke(p, 'invite', {
    action: 'create',
    group,
    email: target.email,
    name: target.name,
    role: group ? 'student' : 'teacher',
  });
try {
  const owner = await account('student'),
    a = await account('teacher'),
    b = await account('teacher'),
    s = await account('student');
  const outsider = await account('stranger'),
    unverified = await account('student', false);
  await assert.rejects(bootstrapOwner(auth, db, unverified.ref.id, unverified.email));
  await assert.rejects(bootstrapOwner(auth, db, owner.ref.id, s.email));
  await bootstrapOwner(auth, db, owner.ref.id, owner.email);
  await checkWrittenWork(owner);
  await bootstrapOwner(auth, db, owner.ref.id, owner.email);
  assert.equal((await owner.ref.get()).get('id'), owner.id);
  await assert.rejects(bootstrapOwner(auth, db, s.ref.id, s.email));
  await denied(invoke(outsider, 'registerProfile', {}));
  await denied(invoke(outsider, 'createGroup', { title: 'Нет' }));
  await denied(adminAction(owner, { email: s.email, teacher: true, name: s.name }));
  await denied(adminAction(a, { action: 'list' }));
  await denied(invite(a, s));
  await checkGroupCreation(a, b, s, owner);
  await checkTeacherPreview(a, b, s, owner);
  await checkPrivateReviews(a, b, s, owner);
  const group = await invoke(a, 'createGroup', { title: 'Проверка' });
  const other = await invoke(b, 'createGroup', { title: 'Другая группа' });
  await denied(invite(a, s, other));
  await denied(invite(s, a, group));
  await denied(invoke(s, 'createGroup', { title: 'Группа ученика' }));
  const firstTime = { name: 'Новичок', email: randomUUID() + '@example.test' };
  const personal = await invite(a, firstTime, group);
  const describe = (token) => invoke(null, 'join', { action: 'describe', token });
  const details = await describe(personal);
  assert.equal(details.existing, false);
  assert.equal(details.title, 'Проверка');
  assert.deepEqual(Object.keys(details.invitedBy).sort(), ['name', 'role']);
  assert.ok(!JSON.stringify(details).includes(firstTime.email));
  await denied(prepare(personal, s.email));
  await assert.rejects(auth.getUserByEmail(firstTime.email), { code: 'auth/user-not-found' });
  const replacement = await invite(a, firstTime, group);
  await denied(describe(personal));
  await denied(prepare(personal, firstTime.email));
  const setupNew = await prepare(replacement, firstTime.email);
  const reserved = await auth.getUserByEmail(firstTime.email);
  assert.equal((await ref(replacement).get()).get('uid'), reserved.uid);
  assert.equal((await db.doc('profiles/' + reserved.uid).get()).exists, false);
  await invoke(a, 'invite', { action: 'revoke', id: ref(replacement).id });
  await denied(describe('setup.' + setupNew));
  const expired = await invite(a, s, group);
  await ref(expired).update({ expires: 0 });
  await denied(join(s, expired));
  await denied(prepare(expired, s.email));
  const revoked = await invite(a, s, group);
  const invalidated = 'setup.' + (await prepare(revoked, s.email));
  await invoke(a, 'invite', { action: 'revoke', id: ref(revoked).id });
  await denied(join(s, revoked));
  await denied(prepare(invalidated, s.email));
  await denied(join(s, invalidated));
  await denied(join(unverified, await invite(owner, unverified)));
  s.name = 'Имя автора';
  await s.ref.update({ name: s.name });
  const token = await invite(a, s, group);
  const changeArchive = (user, action = 'archive') => adminAction(user, { action, group });
  await denied(changeArchive(b));
  await denied(changeArchive(s));
  await changeArchive(a);
  const closed = db.doc('groups/' + group);
  const at = (await closed.get()).get('archivedAt');
  assert.ok(at > 0);
  await changeArchive(a);
  assert.equal((await closed.get()).get('archivedAt'), at);
  await denied(changeArchive(b, 'restore'));
  await denied(adminAction(owner, { action: 'enrol', group }));
  await denied(invite(a, b, group));
  await denied(describe(token));
  await denied(join(s, token));
  await changeArchive(owner, 'restore');
  assert.equal((await closed.get()).get('archivedAt'), undefined);
  assert.equal((await describe(token)).existing, true);
  await assert.rejects(
    invoke(null, 'join', { action: 'prepare', newOnly: true, token, email: s.email }),
    /ALREADY_EXISTS/,
  );
  await denied(join(b, token));
  await denied(prepare(token, b.email));
  const setup = await prepare(token, s.email.toUpperCase());
  assert.match(setup, /^[a-f0-9]{64}$/);
  const resumed = 'setup.' + setup;
  assert.equal(await prepare(token, s.email), setup);
  assert.equal(await prepare(resumed, s.email), setup);
  assert.notEqual((await ref(token).get()).get('setupHash'), setup);
  assert.ok((await invoke(a, 'invite', { action: 'list' })).every((row) => !('setupHash' in row)));
  await denied(join(null, resumed));
  await denied(join(b, resumed));
  await denied(prepare(resumed, b.email));
  assert.equal((await ref(token).get()).get('status'), 'pending');
  const race = await Promise.allSettled([join(s, token), join(s, resumed)]);
  assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1);
  await denied(join(s, token));
  await denied(join(s, resumed));
  await denied(prepare(resumed, s.email));
  const enroll = await invite(b, a, other);
  await join(a, enroll);
  assert.equal((await a.ref.get()).get('teacher'), true);
  assert.deepEqual((await a.ref.get()).get('groups'), [other]);
  await adminAction(owner, { action: 'enrol', group });
  const doc = db.doc('groups/' + group);
  {
    const id = randomUUID();
    const workRef = doc.collection('work').doc(id);
    const issue = {
      id,
      group,
      title: 'Урок',
      lesson: 1,
      lessons: [1],
      words: ['p1-1-1'],
      tasks: ['Страница 1'],
      taskIds: ['x'],
      materialIds: [],
      direction: 'k',
      deadline: '2099-12-10',
    };
    const manage = (user, action, items) => invoke(user, 'assignments', { group, action, items });
    await denied(manage(s, 'publish', [issue]));
    await denied(manage(b, 'publish', [issue]));
    await invoke(a, 'assignments', {
      group,
      action: 'publish',
      items: [issue],
      message: { comment: 'Проверка', changes: [], teacher: 'Подмена' },
    });
    const assigned = (await workRef.get()).data();
    assert.equal(assigned.revision, 1);
    assert.equal(assigned.notice.teacher, a.name);
    assert.equal(assigned.notice.kind, 'new');
    await invoke(s, 'report', { group, assignment: id, count: 1, tasks: [0], revision: 1 });
    await manage(a, 'edit', [
      { ...assigned, tasks: ['Страница 2', 'Страница 1'], taskIds: ['y', 'x'] },
    ]);
    assert.deepEqual((await workRef.get()).data().notice, assigned.notice);
    await assert.rejects(manage(a, 'edit', [assigned]), /ABORTED/);
    const scoreRef = doc.collection('scores').doc(id + '_' + s.id);
    assert.deepEqual((await scoreRef.get()).data().tasks, [1]);
    await invoke(s, 'report', { group, assignment: id, count: 1, tasks: [0], revision: 1 });
    assert.deepEqual((await scoreRef.get()).data().tasks, [1]);
    const current = async () => [(await workRef.get()).data()];
    await denied(manage(s, 'archive', await current()));
    await manage(a, 'archive', await current());
    assert.ok((await workRef.get()).data().archivedAt);
    await manage(a, 'reopen', await current());
    assert.equal((await workRef.get()).data().archivedAt, undefined);
    await manage(a, 'delete', await current());
    assert.equal((await workRef.get()).exists, false);
    const trash = doc.collection('workTrash').doc(id);
    await denied(manage(s, 'restore', [(await trash.get()).data()]));
    await manage(a, 'restore', [(await trash.get()).data()]);
    assert.equal((await workRef.get()).data().id, id);
    assert.deepEqual((await scoreRef.get()).data().tasks, [1]);
    const beforeRecall = (await workRef.get()).data();
    const journal = db.collection('users').doc(a.id).collection('events');
    const previous = (await journal.get()).size;
    await denied(manage(s, 'recall', [beforeRecall]));
    await denied(manage(b, 'recall', [beforeRecall]));
    await assert.rejects(manage(a, 'recall', [assigned]), /ABORTED/);
    assert.equal((await journal.get()).size, previous);
    await manage(a, 'recall', [{ ...beforeRecall, title: 'Подмена' }]);
    await assert.rejects(manage(a, 'recall', [beforeRecall]), /ABORTED/);
    assert.equal((await workRef.get()).exists, false);
    const after = await journal.get();
    assert.equal(after.size, previous + 1);
    const event = after.docs.map((d) => d.data()).find((e) => e.key.startsWith('draft:'));
    const draft = JSON.parse(event.value);
    assert.equal(event.type, 'put');
    assert.ok(event.receivedAt);
    assert.equal(event.key, 'draft:' + draft.id);
    assert.notEqual(draft.id, id);
    assert.equal(draft.title, issue.title);
    assert.equal(draft.deadline, '');
    assert.deepEqual(draft.tasks, beforeRecall.tasks);
    assert.deepEqual(draft.words, beforeRecall.words);
    for (const field of ['notice', 'revision', 'completedAt', 'archivedAt', 'deletedAt'])
      assert.equal(draft[field], undefined);
    await manage(a, 'restore', [(await trash.get()).data()]);
    assert.deepEqual((await scoreRef.get()).data().tasks, [1]);
    // A second device has edited the kept copy since the teacher opened the dialog.
    const changed = journal.doc();
    await changed.create({
      ...event,
      id: changed.id,
      at: event.at + 1,
      value: JSON.stringify({ ...draft, words: ['p1-1-2'] }),
    });
    await invoke(a, 'assignments', {
      group,
      action: 'recall',
      items: await current(),
      draftId: draft.id,
    });
    const drafts = (await journal.get()).docs
      .map((d) => d.data())
      .filter((e) => e.key.startsWith('draft:'));
    assert.equal(new Set(drafts.map((e) => e.key)).size, 2);
    assert.deepEqual(JSON.parse(drafts.find((e) => e.key !== event.key).value).words, issue.words);
    await manage(a, 'restore', [(await trash.get()).data()]);
    await manage(a, 'delete', await current());
    await trash.update({ deletedAt: Date.now() - 31 * 86400000 });
    await assert.rejects(manage(a, 'restore', [(await trash.get()).data()]), /FAILED_PRECONDITION/);
    const written = {
      ...issue,
      id: randomUUID(),
      words: [],
      tasks: ['А', 'Б'],
      taskIds: ['a', 'b'],
      written: { instruction: 'Переведите', taskIds: ['b'] },
    };
    const invalid = (items) => assert.rejects(manage(a, 'publish', items), /INVALID_ARGUMENT/);
    for (const taskIds of [['a', 'a'], ['unknown'], []])
      await invalid([{ ...written, written: { ...written.written, taskIds } }]);
    await manage(a, 'publish', [written]);
    const shuffled = { ...written, revision: 1, tasks: ['Б', 'А'], taskIds: ['b', 'a'] };
    await assert.rejects(
      manage(a, 'edit', [{ ...shuffled, written: null }]),
      /FAILED_PRECONDITION/,
    );
    await assert.rejects(
      manage(a, 'edit', [{ ...shuffled, tasks: ['В', 'А'] }]),
      /FAILED_PRECONDITION/,
    );
    await manage(a, 'edit', [shuffled]);
    await manage(a, 'recall', [{ ...shuffled, revision: 2 }]);
    const writtenDrafts = await db.collection('users').doc(a.id).collection('events').get();
    const recalled = writtenDrafts.docs
      .map((d) => JSON.parse(d.get('value')))
      .find((d) => d.written);
    assert.deepEqual(recalled.written.taskIds, [recalled.taskIds[0]]);
    assert.notEqual(recalled.taskIds[0], 'b');
  }
  const members = (await doc.get()).get('members');
  assert.equal(members.find((m) => m.id === s.id).invitedBy.id, a.id);
  assert.ok(members.some((m) => m.id === owner.id));
  await doc
    .collection('work')
    .doc('work')
    .set({ words: ['one'], tasks: ['first'] });
  const report = { group, assignment: 'work', count: 1, tasks: [0] };
  await changeArchive(owner);
  await denied(changeArchive(s, 'restore'));
  await invoke(s, 'report', report);
  await denied(invoke(s, 'report', { ...report, tasks: [0, 0] }));
  await denied(invoke(s, 'report', { ...report, tasks: [1] }));
  await denied(invoke(b, 'report', report));
  await denied(adminAction(b, { action: 'remove', group, id: s.id }));
  const ask = (p, data) => invoke(p, 'questions', data);
  const list = (p) => ask(p, { action: 'list' });
  const open = (p, id) => ask(p, { action: 'open', id });
  const target = {
    group,
    teacher: a.id,
    teacherEpoch: 0,
    joinedAt: members.find((m) => m.id === s.id).joinedAt,
    visibility: 'private',
  };
  const message = {
    action: 'send',
    owner: s.id,
    id: randomUUID(),
    page: 25,
    text: 'Почему ө?',
    target,
  };
  const privateId = await ask(s, message);
  assert.equal(await ask(s, message), privateId);
  assert.equal((await open(a, privateId)).messages.length, 1);
  assert.equal((await list(a))[0].unread, true);
  for (const p of [owner, b, outsider]) await denied(open(p, privateId));
  assert.deepEqual(await list(owner), []);
  await denied(ask(owner, { ...message, id: randomUUID() }));
  await denied(ask(s, { ...message, text: 'Подмена' }));
  await denied(ask(s, { ...message, id: randomUUID(), target: { ...target, teacher: b.id } }));
  await ask(a, { action: 'read', id: privateId, seq: 1 });
  assert.equal((await list(a))[0].unread, false);
  const reply = { ...message, owner: a.id, id: randomUUID(), thread: privateId, text: 'Ответ' };
  await Promise.all([ask(a, reply), ask(a, reply)]);
  assert.equal((await open(s, privateId)).messages.length, 2);
  await changeArchive(a, 'restore');
  assert.deepEqual((await closed.get()).get('members'), members);
  await ask(s, { action: 'read', id: privateId, seq: 1 });
  assert.equal((await list(s))[0].unread, true);
  await ask(s, { action: 'read', id: privateId, seq: 2 });
  assert.equal((await list(s))[0].unread, false);
  await ask(s, { ...message, id: randomUUID(), thread: privateId, text: 'Уточнение' });
  assert.equal((await list(a))[0].unread, true);
  const shared = { ...message, id: randomUUID(), target: { ...target, visibility: 'group' } };
  const publicId = await ask(s, shared);
  const anonymous = await open(owner, publicId);
  assert.equal(anonymous.thread.role, 'reader');
  assert.equal(anonymous.thread.target, undefined);
  for (const secret of [s.id, s.name, s.email])
    assert.ok(!JSON.stringify(anonymous).includes(secret));
  assert.equal(anonymous.thread.studentName, undefined);
  assert.equal((await open(a, publicId)).thread.studentName, s.name);
  await denied(
    ask(owner, {
      ...shared,
      owner: owner.id,
      id: randomUUID(),
      thread: publicId,
      target: { ...shared.target, joinedAt: members.find((m) => m.id === owner.id).joinedAt },
    }),
  );
  await denied(ask(s, { action: 'hide', id: publicId }));
  await ask(a, { action: 'hide', id: publicId });
  await denied(open(owner, publicId));
  await denied(ask(s, { ...shared, id: randomUUID(), thread: publicId }));
  const remains = await ask(s, { ...shared, id: randomUUID() });
  await adminAction(a, { action: 'remove', group, id: s.id });
  assert.equal((await open(s, privateId)).thread.role, 'archive');
  await denied(open(a, privateId));
  await denied(open(s, remains));
  assert.equal((await open(a, remains)).thread.target, undefined);
  await join(s, await invite(a, s, group));
  await denied(ask(s, { ...message, id: randomUUID() }));
  await denied(open(a, privateId));
  await adminAction(a, { action: 'remove', group, id: s.id });
  await denied(invoke(s, 'report', report));
  assert.equal((await s.ref.get()).get('enrolled'), false);
  assert.ok(!(await doc.get()).get('access').includes(s.id));
  const block = { action: 'block', blocked: true, id: a.id };
  await denied(adminAction(owner, { ...block, id: owner.id }));
  await denied(adminAction(a, { ...block, id: s.id }));
  const outstanding = await invite(a, s, group);
  const thirdGroup = await invoke(b, 'createGroup', { title: 'Новая группа' });
  const unbound = await invite(b, a, thirdGroup);
  await ref(unbound).update({ uid: '', awaitingAccount: true });
  await adminAction(owner, block);
  await denied(list(a));
  assert.equal((await ref(unbound).get()).get('status'), 'revoked');
  assert.equal((await auth.getUser(a.ref.id)).disabled, true);
  await denied(invoke(a, 'registerProfile', {}));
  await denied(join(s, outstanding));
  await adminAction(owner, { ...block, blocked: false });
  assert.equal((await auth.getUser(a.ref.id)).disabled, false);
  await denied(invoke(a, 'registerProfile', {}));
  await denied(join(s, outstanding));
  await delay(1100);
  a.token = await login(a.email);
  assert.equal((await invoke(a, 'registerProfile', {})).id, a.id);
  const fromAdmin = {
    ...message,
    owner: owner.id,
    id: randomUUID(),
    target: { ...target, joinedAt: members.find((m) => m.id === owner.id).joinedAt },
  };
  const archive = await ask(owner, fromAdmin);
  const continued = await ask(owner, {
    ...fromAdmin,
    id: randomUUID(),
    target: { ...fromAdmin.target, visibility: 'group' },
  });
  await ask(a, {
    ...fromAdmin,
    owner: a.id,
    id: randomUUID(),
    thread: continued,
    text: 'Первый ответ',
    target: { ...fromAdmin.target, visibility: 'group' },
  });
  await denied(open(b, archive));
  await adminAction(owner, { action: 'transfer', group, id: b.id });
  await denied(open(a, archive));
  await denied(open(b, archive));
  assert.equal((await open(owner, archive)).thread.role, 'archive');
  const moved = (await open(b, continued)).thread;
  assert.equal(moved.target.teacher, b.id);
  await ask(b, {
    ...fromAdmin,
    id: randomUUID(),
    thread: continued,
    owner: b.id,
    target: moved.target,
    text: 'Продолжим',
  });
  const history = (await open(owner, continued)).messages;
  assert.deepEqual(
    history.slice(1).map((m) => m.teacherEpoch),
    [0, 1],
  );
  assert.equal(history[0].teacherName, undefined);
  await denied(ask(owner, { ...fromAdmin, id: randomUUID() }));
  await adminAction(owner, { action: 'transfer', group, id: a.id });
  await denied(open(a, archive));
  await denied(ask(owner, { ...fromAdmin, id: randomUUID() }));
  await adminAction(owner, { action: 'transfer', group, id: b.id });
  assert.equal((await doc.get()).get('teacher'), b.id);
  await denied(invite(a, s, group));
  const overview = await adminAction(owner, { action: 'list' });
  assert.ok(overview.events.some((e) => e.action === 'Назначен преподаватель'));
  assert.ok(overview.events.some((e) => e.action === 'Аккаунт заблокирован'));
  console.log('Access, invitation race, revocation, transfers and session invalidation OK');
} finally {
  await db.terminate();
}
