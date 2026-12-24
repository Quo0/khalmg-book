import { describe, expect, it } from 'vitest';
import { catalog } from '../../books/domain/book';
import { quizContext, reviewProgress, previewCredit } from './review-progress';

describe('Проверка задания', () => {
  const [a, b, c, d] = catalog;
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
