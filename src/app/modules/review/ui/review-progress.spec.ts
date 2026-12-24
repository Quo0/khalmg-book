import { describe, expect, it } from 'vitest';
import { catalog } from '../../books/domain/book';
import { listeningCategory } from './review-progress';
import {
  quizContext,
  reviewProgress,
  previewCredit,
  reviewWords,
  previewFormats,
} from './review-progress';

describe('Проверка задания', () => {
  const [a, b, c, d] = catalog;
  it('не связывает аудирование записи группы с другой записью учебника', () => {
    expect(listeningCategory([{ id: '1' }, { id: '2', source: 'book' }], '1')).toBe(
      'Произношение в группе',
    );
    expect(listeningCategory([{ id: '1' }])).toBe('Произношение в группе');
    expect(listeningCategory([{ id: '2', source: 'book' }])).toBe('Произношение');
  });
  it('сохраняет порядок задания и показывает недоступные слова', () => {
    expect(reviewWords([d.id, 'p1-1-99', a.id])).toEqual({ words: [d, a], missing: ['p1-1-99'] });
    expect(reviewWords([])).toEqual({ words: [], missing: [] });
  });
  it('для задания предлагает форматы ученика, для урока все направления', () => {
    expect(previewFormats('k', false)).toEqual(['k', 'quiz', 'pairs', 'audio']);
    expect(previewFormats('r', false)).toEqual(['r', 'quiz', 'pairs']);
    expect(previewFormats('both', true)).toEqual(['k', 'r', 'both', 'quiz', 'pairs', 'audio']);
  });
  it('учитывает слово один раз, отделяет открытые проблемы от исправленных и от озвучки', () => {
    const issue = { kind: 'remark', status: 'approved', card: a } as const;
    const report = reviewProgress([a, b, c, d], new Set([a.id, b.id]), [
      issue,
      issue,
      { ...issue, status: 'fixed', card: c },
      { ...issue, kind: 'audio', status: 'pending', card: d },
      { ...issue, card: catalog[55] },
    ]);
    expect(report.rows.map((r) => r.state)).toEqual(['issue', 'ok', 'fresh', 'fresh']);
    expect(report.reviewed).toBe(2);
    expect(report.issues).toBe(2);
    expect(report.fixed).toBe(1);
    expect(reviewProgress([a], new Set(), [issue]).reviewed).toBe(1);
  });
  it('сохраняет случайный порядок, ключ и выбор для обоих направлений', () => {
    const options = [c, b, d, a];
    for (const side of ['k', 'r'] as const) {
      const prompt = side === 'k' ? 'word' : 'ru';
      const answer = side === 'k' ? 'ru' : 'word';
      const snapshot = quizContext({ target: b, options, side }, a);
      expect(snapshot).toContain(b[prompt]);
      expect(snapshot).toContain(options.map((w, i) => i + 1 + '. ' + w[answer]).join('\n'));
      expect(snapshot).toContain('Правильный ответ по ключу · 2');
      expect(snapshot).toContain('Выбрано · 4');
      expect(quizContext({ target: b, options, side }, null)).not.toContain('Выбрано');
    }
  });
  it('зачитывает пробные ответы только в нужных направлениях', () => {
    const keys = new Set([a.id + ':k']);
    expect(previewCredit(keys, a.id, 'both')).toBe(false);
    expect(previewCredit(keys, a.id, 'k')).toBe(true);
    keys.add(a.id + ':r');
    expect(previewCredit(keys, a.id, 'both')).toBe(true);
    expect(previewCredit(keys, b.id, 'r')).toBe(false);
  });
});
