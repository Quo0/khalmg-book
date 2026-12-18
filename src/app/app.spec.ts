import { describe, it, expect } from 'vitest';
import 'fake-indexeddb/auto';
import {
  project,
  credited,
  buildQueue,
  Change,
  parseBackup,
} from './modules/training/domain/study';
import { FsrsScheduler } from './modules/training/infrastructure/fsrs';
import { DexieJournal } from './infrastructure/local';
import { catalog } from './modules/books/domain/book';
const s = new FsrsScheduler();
const make = (id: string, at: number, key = 'w1:k', grade = 3): Change => ({
  id,
  at,
  key,
  type: 'review',
  grade,
});
describe('Хальмг book', () => {
  it('rejects invalid retention and malformed study data before backup import', () => {
    const first = make('a', 1000);
    const backup = (event: object) =>
      parseBackup(JSON.stringify({ format: 'khalmg.v1', changes: [event] }));
    expect(backup(first)).toEqual([first]);
    for (const item of [
      { ...first, retention: 'test' },
      { ...first, type: 'put', key: 'custom:x', value: '{}' },
      { ...first, type: 'put', key: 'position', value: 'bad' },
      { ...first, type: 'put', key: 'plan:a', value: '{}' },
    ]) {
      expect(() => backup(item)).toThrow();
    }
  });
  it('loads all 25 text decks without changing printed row IDs or page coordinates', () => {
    const main = catalog.filter((w) => !w.id.includes('-extra-'));
    const extra = catalog.filter((w) => w.id.includes('-extra-'));
    expect(main).toHaveLength(1212);
    expect(extra).toHaveLength(7);
    expect(
      extra.every(
        (w) => w.lesson === 21 && w.page === 214 && !w.crop && w.word && w.ipa && w.pos && w.ru,
      ),
    ).toBe(true);
    expect(extra[0]).toMatchObject({ id: 'p1-21-extra-1', ru: 'по колено' });
    expect(extra[4].ru).toContain('по макушку');
    expect(main.every((w) => w.word && w.ipa && w.pos && w.ru && w.crop)).toBe(true);
    expect(new Set(catalog.map((w) => w.id)).size).toBe(1219);
    expect(main.every((w) => w.id === `p1-${w.lesson}-${w.number}`)).toBe(true);
    expect(catalog[226]).toMatchObject({ id: 'p1-5-53', word: 'дала', page: 61 });
    expect(catalog[227]).toMatchObject({ id: 'p1-6-1', word: 'хайг', page: 69 });
    expect(catalog.at(-1)).toMatchObject({ id: 'p1-25-45', word: 'оркх', page: 246 });
    expect(catalog[37].word).toBe('күүкн');
    expect(catalog[38].lesson).toBe(2);
    expect(catalog[38].page).toBe(33);
  });
  it('merges unordered duplicate reviews, undo and independent directions', async () => {
    await s.ready;
    const a = make('a', 1000),
      b = make('b', 90000, 'w1:r'),
      c = make('c', 95000, 'w1:k', 1);
    const result = project([b, c, a, a], s);
    expect(result.history).toHaveLength(3);
    expect(credited(result, 'w1', 'both')).toBe(true);
    expect(result.cards['w1:k'].reps).toBe(2);
    expect(result.cards['w1:r'].reps).toBe(1);
    expect(project([c, b, a], s)).toEqual(result);
    expect(
      project([b, c, a, { type: 'undo', id: 'u', key: 'a', at: 99999 }], s).success.has('w1:k'),
    ).toBe(false);
  });
  it('limits new words, prioritizes due cards and spaces reverse directions', async () => {
    await s.ready;
    const now = Date.now();
    const r = project([make('a', now - 86400000, 'w1:k', 1)], s);
    const queue = buildQueue(['w2', 'w3', 'w1'], r, now, 1, 'both', false);
    expect(queue[0]).toBe('w1:k');
    expect(queue).not.toContain('w3:k');
    expect(buildQueue(['a', 'b'], r, now, 0, 'both', true)).toEqual(['a:k', 'b:k', 'a:r', 'b:r']);
  });
  it('preserves the historical retention target during replay', async () => {
    await s.ready;
    const event = make('a', 10000, 'w2:k', 4);
    const low = project([{ ...event, type: 'review', grade: 4, retention: 0.85 }], s);
    const high = project([{ ...event, type: 'review', grade: 4, retention: 0.95 }], s);
    expect(high.cards['w2:k'].due).toBeLessThan(low.cards['w2:k'].due);
  });
  it('persists pending events per profile, rejects duplicate deliveries and preserves new writes on ack', async () => {
    const j = new DexieJournal();
    await s.ready;
    const event = make('a', 1000);
    await j.merge('one', [event], s, true);
    await j.merge('one', [event], s, false);
    expect(await j.list('two')).toHaveLength(0);
    await j.merge('one', [make('b', 90000)], s, true);
    await j.ack('one', ['a']);
    expect(await j.list('one')).toHaveLength(2);
    expect((await j.pending('one')).map((e) => e.id)).toEqual(['b']);
  });
});
