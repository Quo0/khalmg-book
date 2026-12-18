import { expect, it } from 'vitest';
import { catalog } from '../../books/domain/book';
import { quizTargets } from './quiz';
import { roundKeys } from './round';

const keys = ['p1-1-3:r', 'p1-1-2:k', 'p1-1-1:k', 'p1-1-2:r', 'p1-1-1:r'];
const targets = quizTargets(catalog, keys);
it('ограничивает очередь по словам с учётом разных сроков направлений', () => {
  expect(roundKeys(keys, targets, 2, false)).toEqual([keys[0], keys[1], keys[3]]);
  expect(roundKeys(keys, targets, 0, false)).toEqual([]);
  expect(roundKeys(keys, targets, 10, true)).toBe(keys);
});
it('свободная подборка сохраняет обе доступные стороны выбранных слов', () => {
  const result = roundKeys(keys, targets, 2, true);
  const words = new Set(result.map((key) => key.slice(0, -2)));
  expect(words.size).toBe(2);
  expect(result).toEqual(keys.filter((key) => words.has(key.slice(0, -2))));
});
