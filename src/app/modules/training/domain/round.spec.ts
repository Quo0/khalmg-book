import { afterEach, expect, it, vi } from 'vitest';
import { catalog } from '../../books/domain/book';
import { quizTargets } from './quiz';
import { roundKeys, shuffledKeys } from './round';

const keys = ['p1-1-3:r', 'p1-1-2:k', 'p1-1-1:k', 'p1-1-2:r', 'p1-1-1:r'];
const targets = quizTargets(catalog, keys);
afterEach(() => {
  vi.restoreAllMocks();
});

it('ограничивает очередь по словам с учётом разных сроков направлений', () => {
  expect(roundKeys(keys, targets, 2)).toEqual([keys[0], keys[1], keys[3]]);
  expect(roundKeys(keys, targets, 0)).toEqual([]);
  expect(roundKeys(keys, targets, 10)).toBe(keys);
});
it('перемешивает даже полную подборку, не теряет направления и не меняет исходную очередь', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const original = [...targets];
  const result = shuffledKeys(targets, 3);
  expect(result).not.toEqual(keys);
  expect([...result].sort()).toEqual([...keys].sort());
  expect(new Set(result.slice(0, 3).map((key) => key.slice(0, -2))).size).toBe(3);
  expect(targets).toEqual(original);
});
it('в короткой подборке сохраняет обе стороны и разделяет их другим словом', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  expect(shuffledKeys(targets, 1)).toEqual([keys[1], keys[3]]);
  expect(shuffledKeys([targets[1], targets[0]], 2)).toEqual([keys[1], keys[0], keys[3]]);
});
