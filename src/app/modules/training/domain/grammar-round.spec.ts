import { describe, expect, it, vi } from 'vitest';
import { grammarLessons } from '../../books/domain/grammar-index';
import { grammarRound, grammarTopics } from './grammar-round';

const lessons = await Promise.all(
  [1, 2].map(async (n) => (await grammarLessons.get(n)!()).default),
);
const steps = grammarTopics(lessons, new Set()).flatMap((g) => g.topics.flatMap((t) => t.steps));

describe('Грамматика в тренировке', () => {
  it('выбирает темы по уроку, даже если ключи тем совпадут', () => {
    const same = { ...lessons[0], lesson: 3 };
    const groups = grammarTopics([lessons[0], same], new Set(['1/point']));
    expect(groups[0].topics[0].checked).toBe(false);
    expect(groups[1].topics[0].checked).toBe(true);
    expect(groups[1].topics[0].steps[0].lesson).toBe(3);
  });
  it('без перемешивания сохраняет порядок учебника и ограничивает длину занятия', () => {
    expect(steps).toHaveLength(50);
    const short = grammarRound(steps, 26, false);
    expect(short).toEqual(steps.slice(0, 26));
    expect(short[24].lesson).toBe(1);
    expect(short[25].lesson).toBe(2);
    expect(grammarRound([], 5, true)).toEqual([]);
  });
  it('перемешивает общий список до отбора, без повторов и изменения исходника', () => {
    const original = [...steps];
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    try {
      const full = grammarRound(steps, 50, true);
      const short = grammarRound(steps, 10, true);
      expect(short).toEqual(full.slice(0, 10));
      expect(new Set(short.map((s) => s.lesson))).toEqual(new Set([1, 2]));
      expect(new Set(full)).toEqual(new Set(original));
      expect(full).toHaveLength(steps.length);
      expect(steps).toEqual(original);
    } finally {
      random.mockRestore();
    }
  });
});
