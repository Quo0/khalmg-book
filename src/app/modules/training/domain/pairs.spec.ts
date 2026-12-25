import { describe, it, expect, vi } from 'vitest';
import { catalog } from '../../books/domain/book';
import { startPairs, removePair, type Board } from './pairs';

const visible = (board: Board) => board.k.filter((w) => !!w);
describe('Пары', () => {
  it('можно сохранить порядок слов слева, но переводы справа всегда перемешаны', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    try {
      const words = catalog.slice(0, 7);
      const board = startPairs(words, false);
      expect(board.k).toEqual(words.slice(0, 5));
      expect(board.waiting).toEqual(words.slice(5));
      expect(board.r).not.toEqual(board.k);
      expect(startPairs(words, true).k).not.toEqual(board.k);
    } finally {
      random.mockRestore();
    }
  });
  it('fills only the gaps when two pairs remain', () => {
    let board = startPairs(catalog.slice(0, 12));
    expect(visible(board)).toHaveLength(5);
    expect(board.r).not.toEqual(board.k);
    for (const n of [4, 3]) {
      board = removePair(board, visible(board)[0].id);
      expect(visible(board)).toHaveLength(n);
      expect(board.waiting).toHaveLength(7);
    }
    const removed = visible(board)[0].id;
    const updated = removePair(board, removed);
    expect(visible(updated)).toHaveLength(5);
    expect(updated.waiting).toHaveLength(4);
    for (const side of ['k', 'r'] as const) {
      board[side].forEach((w, i) => {
        if (w && w.id !== removed) expect(updated[side][i]).toBe(w);
      });
    }
    expect(removePair(updated, removed)).toBe(updated);
  });
  for (const n of [1, 2, 4, 5, 6, 7, 8, 20, 38]) {
    it('exhausts ' + n + ' words exactly once, including a partial refill', () => {
      const pool = catalog.slice(0, n);
      let board = startPairs(pool);
      const done = new Set<string>();
      for (let i = 0; i < n; i++) {
        const words = visible(board);
        expect(words.length).toBeGreaterThan(0);
        expect(words.length).toBeLessThanOrEqual(5);
        expect(new Set(board.r.filter(Boolean))).toEqual(new Set(words));
        done.add(words[0].id);
        board = removePair(board, words[0].id);
      }
      expect(done).toEqual(new Set(pool.map((w) => w.id)));
      expect(visible(board)).toHaveLength(0);
      expect(board.waiting).toHaveLength(0);
    });
  }
  it('defers ambiguous matches without losing them', () => {
    const [a, b] = catalog;
    const board = startPairs([a, { ...b, ru: a.ru }]);
    expect(visible(board)).toHaveLength(1);
    expect(visible(removePair(board, visible(board)[0].id))).toHaveLength(1);
  });
});
