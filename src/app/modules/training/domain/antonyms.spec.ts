import { describe, expect, it, vi } from 'vitest';
import { catalog, lessons } from '../../books/domain/book';
import { antonymPairs, partnerLesson, selectAntonym, startAntonyms } from './antonyms';

const all = new Set(lessons.map((l) => l.lesson!));
const pairs = antonymPairs(all);
const normalize = (s: string) => s.replaceAll('ё', 'е');

describe('Антонимы', () => {
  it('опирается на значения в словаре и охватывает все уроки', () => {
    const cards = new Set(catalog);
    const used = new Set<number>();
    const terms = new Set<string>();
    for (const { left, right } of pairs) {
      for (const t of [left, right]) {
        for (const entry of t.entries) {
          expect(cards.has(entry)).toBe(true);
          expect(
            t.ru.split(', ').some((gloss) => normalize(entry.ru).includes(normalize(gloss))),
            entry.word,
          ).toBe(true);
          used.add(entry.lesson);
          const key = entry.word + ' ' + (t.context ?? '');
          expect(terms.has(key), key).toBe(false);
          terms.add(key);
        }
      }
    }
    expect(used).toEqual(all);
    expect(pairs).toHaveLength(86);
    expect(antonymPairs(all, false)).toEqual(pairs.filter((p) => !p.contextual));
  });

  it('выводит только полные пары и только варианты из выбранных уроков', () => {
    const first = antonymPairs(new Set([1, 2]));
    expect(first.map((p) => [p.left.word, p.right.word])).toEqual([
      ['эн', 'тер'],
      ['ээ', 'биш'],
      ['ут', 'ахр'],
      ['цаһан', 'хар'],
      ['зузан', 'нимгн'],
      ['шин', 'хуучн'],
      ['сән', 'му'],
    ]);
    const six = antonymPairs(new Set([6]));
    expect(six.find((p) => p.left.word === 'өргн')?.right.word).toBe('уутьхн');
    expect(six.filter((p) => p.left.word === 'өмн').map((p) => p.left.context)).toEqual([
      'место',
      'сторона света',
      'время',
    ]);
    const both = antonymPairs(new Set([6, 21]));
    expect(both.find((p) => p.left.word === 'өргн')?.right.word).toBe('уутьхн / нәрн');
    expect(antonymPairs(new Set([21])).some((p) => p.right.word.includes('нәрн'))).toBe(false);
  });

  it('подсказывает урок с недостающим словом', () => {
    expect(antonymPairs(new Set())).toEqual([]);
    expect(partnerLesson(new Set(), true)).toBeUndefined();
    for (const n of all)
      for (const include of [true, false]) {
        const selected = new Set([n]);
        if (antonymPairs(selected, include).length) continue;
        const other = partnerLesson(selected, include);
        expect(other, n.toString()).toBeDefined();
        expect(antonymPairs(selected.add(other!), include).length).toBeGreaterThan(0);
      }
  });

  it('оставляет ошибку на поле, снимает выбор и позволяет собрать все пары в любом порядке', () => {
    let game = startAntonyms(pairs, 'all');
    const choose = (term: (typeof pairs)[number]['left']) =>
      (game = selectAntonym(game, pairs, term));
    expect(game.pool.length).toBe(2 * pairs.length);
    const pool = game.pool;
    choose(pairs[0].right);
    choose(pairs[1].left);
    expect(game.pool).toBe(pool);
    expect(game.wrong).toBe(pairs[1].left);
    choose(pairs[0].right);
    expect(game.selected).toBeUndefined();
    expect(game.wrong).toBeUndefined();
    for (const { left, right } of pairs.slice().reverse()) {
      choose(right);
      choose(left);
      expect(game.pool).not.toContain(right);
      expect(game.pool).not.toContain(left);
      const previous = game;
      choose(left);
      expect(game).toBe(previous);
    }
    expect(game.mistakes).toBe(1);
    expect(game.solved).toEqual(pairs);
    expect(game.pool).toHaveLength(0);
  });

  it('пополняет только свободные места после пятой пары, игнорируя ошибки и слова в очереди', () => {
    let game = startAntonyms(pairs, 20);
    const first = game.pool;
    const active = pairs.filter((p) => first.includes(p.left));
    expect(active).toHaveLength(10);
    expect(game.waiting).toHaveLength(76);
    expect(selectAntonym(game, pairs, game.waiting[0].left)).toBe(game);
    game = selectAntonym(game, pairs, active[0].left);
    game = selectAntonym(game, pairs, active[1].right);
    game = selectAntonym(game, pairs, active[0].left);
    expect(game.pool).toBe(first);
    for (const [i, pair] of active.slice(0, 5).entries()) {
      const previous = game;
      game = selectAntonym(selectAntonym(game, pairs, pair.left), pairs, pair.right);
      expect(game.pool).toHaveLength(20);
      first.forEach((t, index) => {
        if (t && active.slice(i + 1).some((p) => p.left === t || p.right === t))
          expect(game.pool[index]).toBe(t);
      });
      if (i < 4) {
        expect(game.pool.filter(Boolean)).toHaveLength(20 - 2 * (i + 1));
        expect(game.waiting).toHaveLength(76);
      } else {
        expect(game.pool.filter(Boolean)).toHaveLength(20);
        expect(game.waiting).toEqual(previous.waiting.slice(5));
        for (const p of previous.waiting.slice(0, 5)) {
          expect(game.pool).toContain(p.left);
          expect(game.pool).toContain(p.right);
        }
      }
    }
    expect(game.mistakes).toBe(1);
  });

  it.each([20, 40, 50] as const)(
    'при лимите %i можно собрать все пары, включая неполное пополнение',
    (limit) => {
      for (const mix of [false, true]) {
        let game = startAntonyms(pairs, limit, mix);
        let remaining = pairs.length;
        while (remaining) {
          const active = pairs.filter((p) => game.pool.includes(p.left));
          expect(active.length).toBeGreaterThan(0);
          expect(active.length).toBeLessThanOrEqual(limit / 2);
          expect(active.length + game.waiting.length).toBe(remaining);
          expect(game.pool.filter(Boolean)).toHaveLength(active.length * 2);
          expect(active.every((p) => game.pool.includes(p.right))).toBe(true);
          const pair = active.at(-1)!;
          game = selectAntonym(selectAntonym(game, pairs, pair.right), pairs, pair.left);
          remaining--;
          if (game.solved.length % 5 === 0)
            expect(game.pool.filter(Boolean)).toHaveLength(Math.min(remaining * 2, limit));
        }
        expect(game.pool).toEqual([]);
        expect(new Set(game.solved)).toEqual(new Set(pairs));
        expect(game.mistakes).toBe(0);
      }
    },
  );

  it('перемешивает оставшиеся слова только при включённом флажке и только после пяти пар', () => {
    let game = startAntonyms(pairs, 20, true);
    const before = game.pool;
    const active = pairs.filter((p) => before.includes(p.left));
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    try {
      for (const p of active.slice(0, 5)) {
        game = selectAntonym(selectAntonym(game, pairs, p.left), pairs, p.right);
        if (game.solved.length < 5)
          expect(game.pool.every((t, i) => !t || t === before[i])).toBe(true);
      }
      expect(game.pool.some((t, i) => before.includes(t) && t !== before[i])).toBe(true);
    } finally {
      random.mockRestore();
    }
  });

  it('короткая подборка обходится без лишних ячеек', () => {
    const game = startAntonyms(pairs.slice(0, 3), 50, true);
    expect(game.pool).toHaveLength(6);
    expect(game.waiting).toHaveLength(0);
  });
});
