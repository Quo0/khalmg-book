import { describe, expect, it } from 'vitest';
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
    let game = startAntonyms(pairs);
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
});
