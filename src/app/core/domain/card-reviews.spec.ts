import { expect, it } from 'vitest';
import { reviewSection, reviewLabel } from './card-reviews';

it('опубликованная запись хранится в учебнике независимо от закрытых заявок', () => {
  for (const s of ['new', 'question', 'pending', 'working', 'ready'] as const)
    expect(reviewSection(s)).toBe('open');
  for (const s of ['closed', 'declined', 'fixed', 'withdrawn', 'replaced'] as const)
    expect(reviewSection(s)).toBe('closed');
  expect(reviewSection('published')).toBe('published');
});

it('отказ в правке и отклонение записи различимы в истории', () => {
  expect(reviewLabel('declined', 'remark')).toBe('Не буду делать');
  expect(reviewLabel('declined', 'audio')).toBe('Отклонено');
  expect(reviewLabel('fixed', 'remark')).toBe('Сделано');
  expect(reviewLabel('closed', 'remark')).toBe('Закрыто');
});
