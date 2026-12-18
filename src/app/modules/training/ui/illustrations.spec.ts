import { describe, expect, it } from 'vitest';
import { catalog } from '../../books/domain/book';
import { cardIllustration } from './illustrations';

describe('Иллюстрации слов', () => {
  it('использует постоянные ключи всех карточек, включая омонимы', () => {
    const images = catalog.map(cardIllustration);
    expect(images).toEqual(catalog.map(({ id }) => '/cards.svg#' + id));
    expect(new Set(images).size).toBe(1212);
    const homonyms = catalog.filter((row) => row.word === 'зуух');
    expect(homonyms.map(cardIllustration)).toEqual(['/cards.svg#p1-23-40', '/cards.svg#p1-24-14']);
  });

  it('для личной записи проверяет и слово, и перевод', () => {
    const entry = catalog.find((row) => row.id === 'p1-14-29')!;
    const custom = { ...entry, id: 'my-word', lesson: 0 };
    expect(cardIllustration(custom)).toBe(cardIllustration(entry));
    expect(cardIllustration({ ...custom, word: 'другое слово' })).toBeUndefined();
    expect(cardIllustration({ ...custom, ru: 'овощ' })).toBeUndefined();
    expect(cardIllustration({ ...entry, id: 'unknown' })).toBeUndefined();
  });
});
