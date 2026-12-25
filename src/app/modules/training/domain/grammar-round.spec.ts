import { describe, expect, it, vi } from 'vitest';
import { grammarLessons } from '../../books/domain/grammar-index';
import { grammarRound, grammarCatalog, grammarSelection, markTasks } from './grammar-round';

const lessons = await Promise.all(
  [1, 2].map(async (n) => (await grammarLessons.get(n)!()).default),
);
const catalog = grammarCatalog(lessons);
const tasks = catalog.flatMap((g) => g.tasks);
const steps = tasks.map((t) => t.step);

describe('Грамматика в тренировке', () => {
  it('различает одинаковые ключи тем и фраз в большой книге', () => {
    const groups = grammarCatalog(
      Array.from({ length: 25 }, (_, i) => ({ ...lessons[0], lesson: i + 1 })),
    );
    const end = groups[24];
    const selected = markTasks(new Set(), end.tasks, true);
    expect(selected.size).toBe(25);
    expect(grammarSelection(groups[0].tasks, selected).count).toBe(0);
    expect(grammarSelection(end.topics[0].tasks, selected).checked).toBe(true);
    expect(end.topics[0].tasks[0].step.lesson).toBe(25);
  });
  it('отмечает урок и тему частично, восстанавливает всю ветку одним выбором', () => {
    const lesson = catalog[0];
    const topic = lesson.topics[0];
    const all = markTasks(new Set(), tasks, true);
    const part = markTasks(all, [topic.tasks[0]], false);
    expect(grammarSelection(lesson.tasks, part)).toEqual({
      checked: false,
      partial: true,
      count: 24,
    });
    expect(grammarSelection(topic.tasks, part)).toEqual({
      checked: false,
      partial: true,
      count: 4,
    });
    expect(markTasks(part, topic.tasks, true)).toEqual(all);
    const none = markTasks(part, lesson.tasks, false);
    expect(grammarSelection(topic.tasks, none)).toEqual({
      checked: false,
      partial: false,
      count: 0,
    });
    expect(grammarSelection(catalog[1].tasks, none).checked).toBe(true);
    expect(markTasks(none, lesson.tasks, true)).toEqual(all);
  });
  it('различает четыре вида упражнений в первых двух уроках', () => {
    expect(
      ['words', 'letters', 'completeWord', 'completeSentence'].map(
        (kind) => tasks.filter((t) => t.kind === kind).length,
      ),
    ).toEqual([10, 8, 6, 26]);
    expect(tasks.filter((t) => t.kind === 'completeWord').map((t) => t.step.item.line)).toEqual([
      'Эн ширә[й]?',
      'Эн сандл[ый]?',
      'Эн багш[ий]?',
      'торһн[а]',
      'көвүн[ә]',
      'чон[ын]',
    ]);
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
