import { expect, it } from 'vitest';
import { reviewSection, reviewLabel, needsReview, proposedResolution } from './card-reviews';

it('опубликованная запись хранится в учебнике независимо от закрытых заявок', () => {
  for (const s of ['new', 'question', 'pending', 'working', 'ready', 'revision'] as const)
    expect(reviewSection(s)).toBe('open');
  for (const s of ['closed', 'declined', 'fixed', 'withdrawn', 'replaced'] as const)
    expect(reviewSection(s)).toBe('closed');
  expect(reviewSection('published')).toBe('published');
});

it('подтверждение остаётся у преподавателя после прочтения, доработка видна администратору', () => {
  expect(needsReview({ status: 'ready', unread: false }, false)).toBe(true);
  expect(needsReview({ status: 'ready', unread: true }, true)).toBe(false);
  expect(needsReview({ status: 'revision', unread: false }, true)).toBe(true);
  expect(needsReview({ status: 'revision', unread: false }, false)).toBe(false);
  expect(needsReview({ status: 'closed', unread: true }, false)).toBe(true);
  expect(proposedResolution([{ status: 'ready' }])).toBe('fixed');
  expect(proposedResolution([{ status: 'ready', resolution: 'declined' }])).toBe('declined');
});

it('отказ в правке и отклонение записи различимы в истории', () => {
  expect(reviewLabel('declined', 'remark')).toBe('Не буду делать');
  expect(reviewLabel('declined', 'audio')).toBe('Отклонено');
  expect(reviewLabel('fixed', 'remark')).toBe('Сделано');
  expect(reviewLabel('closed', 'remark')).toBe('Закрыто');
});
