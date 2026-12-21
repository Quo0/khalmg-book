import { test } from 'node:test';
import assert from 'node:assert/strict';
import { issueItem } from '../functions/review-export.cjs';
import { localVersion, selectOne } from './card-review.mjs';

const card = { id: 'p1-1-1', lesson: 1, word: 'эн', page: 24, edition: 'pkkya-1' };
const ticket = {
  id: 't1',
  kind: 'remark',
  version: 3,
  author: 'private',
  card,
  category: 'Картинка',
  suggestion: 'private',
  history: [
    {
      by: 'Анна',
      text: 'secret',
      files: [
        { name: 'private.png', id: 'a', size: 1, type: 'image/png', sha256: 'abc' },
        { id: 'b' },
      ],
    },
  ],
};
test('экспорт содержит только подтверждённую редакцию и выбранные файлы', () => {
  const draft = { id: 't1', version: 3, text: 'Проверить подпись', files: ['a'] };
  const item = issueItem(ticket, draft);
  assert(!/private|secret|Анна/.test(JSON.stringify(item)));
  assert.deepEqual(item.files, [{ id: 'a', size: 1, type: 'image/png', sha256: 'abc' }]);
  assert.throws(() => issueItem(ticket, { ...draft, files: ['z'] }));
  assert.throws(() => issueItem(ticket, { ...draft, version: 2 }));
  assert.throws(() => issueItem({ ...ticket, kind: 'audio' }, draft));
  assert.throws(() => issueItem({ ...ticket, status: 'closed' }, draft));
});
test('срок хранения зависит только от последнего решения и вида обращения', async () => {
  const { deleteAfter } = await import('../functions/review-cleanup.cjs');
  const updated = Date.now();
  for (const kind of ['audio', 'remark']) {
    const terminal =
      kind === 'audio' ? ['declined', 'replaced', 'withdrawn'] : ['declined', 'fixed', 'closed'];
    for (const status of terminal)
      assert.equal(deleteAfter({ kind, status, updated }), updated + 30 * 86400000);
    for (const status of [
      'published',
      'pending',
      'working',
      'ready',
      'revision',
      'question',
      'new',
    ])
      assert.equal(deleteAfter({ kind, status, updated }), null);
    assert.equal(deleteAfter({ kind, status: 'declined' }), null);
  }
  assert.equal(deleteAfter({ kind: 'audio', status: 'closed', updated }), null);
});

test('локальная проверка версии и однозначность номера', async () => {
  const version = await localVersion(card);
  assert.match(version, /^[a-f0-9]{64}$/);
  assert.equal(await localVersion({ ...card, id: '../../secret' }), null);
  assert.equal(selectOne([{ id: '123456789' }], '12345678').id, '123456789');
  assert.throws(() => selectOne([{ id: '123456789' }, { id: '123456780' }], '12345678'));
});
test('очистка сохраняет опубликованный звук, материалы замечания и записи на проверке', async () => {
  const { canDelete } = await import('../functions/review-cleanup.cjs');
  const day = 86400000,
    now = 40 * day;
  const ready = { status: 'published', updated: 0, mediaIds: ['keep'] };
  assert.equal(canDelete('reviewInbox', now - day - 1, null, '', now), true);
  assert.equal(canDelete('reviewMedia', 0, ready, 'keep', now), false);
  assert.equal(canDelete('reviewMedia', 0, ready, 'orphan', now), true);
  assert.equal(canDelete('bookAudio', 0, ready, '', now), false);
  assert.equal(canDelete('bookAudio', 0, { ...ready, status: 'pending' }, '', now), false);
  assert.equal(canDelete('bookAudio', 0, { ...ready, status: 'declined' }, '', now), true);
  assert.equal(
    canDelete('bookAudio', 0, { ...ready, status: 'withdrawn', updated: now - day }, '', now),
    false,
  );
});
test('отсутствующий локальный источник требует сверки до применения', async () => {
  const version = await localVersion(card, '.local/missing-review-fixture/');
  assert.equal(version, null);
});
