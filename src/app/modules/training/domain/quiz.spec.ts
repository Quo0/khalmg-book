import { describe, expect, it, vi } from 'vitest';
import { catalog, Entry } from '../../books/domain/book';
import { buildRound, makeQuestion, quizPool, quizTargets, type QuizPlan } from './quiz';

const first = catalog.filter((w) => w.lesson === 1);
const lessonPlan = (
  lesson: number,
  direction: 'k' | 'r' | 'both',
  limit: number,
  previous = false,
): QuizPlan => ({
  entries: catalog,
  targets: quizTargets(
    catalog,
    catalog
      .filter((w) => w.lesson === lesson)
      .flatMap((w) =>
        direction === 'both' ? [w.id + ':k', w.id + ':r'] : [w.id + ':' + direction],
      ),
  ),
  limit,
  previous,
  double: false,
});

describe('Варианты ответа', () => {
  it('без перемешивания задаёт первые вопросы по порядку, сохраняя случайные варианты', () => {
    const plan = lessonPlan(2, 'k', 3);
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    try {
      const ordered = buildRound({ ...plan, shuffleWords: false });
      expect(ordered.map((q) => q.target.word)).toEqual(['аав', 'махн', 'хөн']);
      expect(ordered[0].options[0]).not.toBe(ordered[0].target);
      expect(buildRound({ ...plan, shuffleWords: true })[0].target.word).toBe('махн');
    } finally {
      random.mockRestore();
    }
  });
  it('keeps questions within the chosen lesson and mixes options from the preceding lesson', () => {
    const round = buildRound(lessonPlan(3, 'both', 10, true));
    expect(round).toHaveLength(10);
    expect(new Set(round.map((q) => q.target.id))).toHaveLength(10);
    expect(round.filter((q) => q.side === 'k')).toHaveLength(5);
    for (const q of round) {
      expect(q.target.lesson).toBe(3);
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options.map((w) => w.id)).size).toBe(4);
      expect(q.options).toContain(q.target);
      expect(new Set(q.options.map((w) => w.lesson))).toEqual(new Set([2, 3]));
      expect(q.options.filter((w) => w.lesson === 3).length).toBeGreaterThan(1);
    }
  });
  it('supports either direction, first lesson, and opting out of previous words', () => {
    for (const lesson of [1, 3]) {
      for (const side of ['k', 'r'] as const) {
        const round = buildRound(lessonPlan(lesson, side, 99));
        expect(round.length).toBe(lesson === 1 ? 38 : 46);
        expect(
          round.every((q) => q.side === side && q.options.every((w) => w.lesson === lesson)),
        ).toBe(true);
      }
    }
  });
  it('uses the entire lesson for alternatives even for one assigned word', () => {
    const plan = lessonPlan(1, 'r', 10);
    const [q] = buildRound({ ...plan, targets: plan.targets.slice(0, 1) });
    expect(q.target).toBe(first[0]);
    expect(q.options).toHaveLength(4);
    expect(buildRound({ ...plan, targets: [] })).toHaveLength(0);
  });
  it('uses the selected words and only their eligible sides in a mixed daily quiz', () => {
    const custom = { ...first[0], id: 'custom', lesson: 0, word: 'моё', ru: 'своё' };
    const entries = [...catalog, custom];
    const keys = ['p1-1-1:r', 'p1-3-1:k', 'custom:k'];
    const targets = quizTargets(entries, keys);
    const round = buildRound({ entries, targets, limit: 10, previous: false, double: false });
    expect(round.map((q) => q.target.id + ':' + q.side).sort()).toEqual([...keys].sort());
    expect(round.every((q) => q.options.length === 4)).toBe(true);
    expect(round.find((q) => q.target.lesson === 3)!.options.every((w) => w.lesson === 3)).toBe(
      true,
    );
  });
  it('checks both sides of each assigned word even with a limited round', () => {
    const plan = lessonPlan(1, 'both', 5);
    expect(plan.targets).toHaveLength(38);
    const round = buildRound({ ...plan, double: true });
    expect(round).toHaveLength(10);
    for (const q of round.slice(0, 5))
      expect(round.some((r) => r.target.id === q.target.id && r.side !== q.side)).toBe(true);
  });
  it('prevents synonymous and duplicate choices on both sides', () => {
    const item = (n: number, word: string, ru: string): Entry => ({
      ...first[0],
      id: String(n),
      word,
      ru,
    });
    const rows = [
      item(1, 'тедн', 'они'),
      item(2, 'эдн', 'Они'),
      item(3, 'ТЕДН', 'другое'),
      item(4, 'б', 'они, эти'),
      item(5, 'в', 'три'),
      item(6, 'г', 'четыре'),
      item(7, 'д', 'пять'),
    ];
    for (const side of ['r', 'k'] as const) {
      const q = makeQuestion(rows[0], side, rows);
      expect(q!.options.map((w) => w.id).sort()).toEqual(['1', '5', '6', '7']);
    }
    expect(makeQuestion(rows[0], 'k', rows.slice(0, 4))).toBeUndefined();
  });
  it('keeps printed row numbers out of word alternatives', () => {
    const words = catalog.filter((w) => w.lesson >= 5 && !w.id.includes('-extra-'));
    expect(
      words.every(
        (w) => w.crop?.wordStart && w.crop.wordStart > 210 && w.crop.wordStart < w.crop.word,
      ),
    ).toBe(true);
    const lesson6 = words.filter((w) => w.lesson === 6);
    expect(lesson6[0].crop?.wordStart).toBe(275);
    expect(lesson6[9].crop?.wordStart).toBe(289);
  });
  it('supports PDF fragments and never mutates the source order', () => {
    const scans = quizPool(catalog, 7, true);
    const ids = scans.map((w) => w.id);
    expect(
      buildRound(lessonPlan(7, 'r', 5, true)).every(
        (q) => q.options.length === 4 && q.options.every((w) => !!w.crop),
      ),
    ).toBe(true);
    expect(scans.map((w) => w.id)).toEqual(ids);
  });
});
