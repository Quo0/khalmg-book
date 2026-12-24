import { expect, it } from 'vitest';
import { ReviewFiles } from './review-files';
import { ReviewComparison } from '../../../core/domain/card-reviews';

it('отмена ответа очищает приложенные файлы перед переходом к другому замечанию', () => {
  const picker = new ReviewFiles();
  const file = new File(['example'], 'picture.png', { type: 'image/png' });
  const url = URL.createObjectURL(file);
  picker.items.set([{ file, url }]);
  picker.reset();
  expect(picker.files()).toEqual([]);
});
it('при изменении общей записи нужно повторно открыть предложение', () => {
  const view = new ReviewComparison(4, 'old');
  expect(view.matches(4, 'new')).toBe(false);
  expect(view.matches(5, 'old')).toBe(false);
  expect(view.matches(4, 'old')).toBe(true);
});
it('снятие касается одобренной записи, даже пока каталог озвучки обновляется', () => {
  const item = { id: 'take', version: 2, kind: 'audio', status: 'published' } as const;
  const published = ReviewComparison.forItem(item, 'previous');
  expect(published.audio).toBe('take');
  expect(published.matches(2, ReviewComparison.forItem(item, 'take').audio)).toBe(true);
  expect(published.matches(3, 'take')).toBe(false);
  const pending = ReviewComparison.forItem({ ...item, status: 'pending' }, 'previous');
  expect(pending.audio).toBe('previous');
  expect(pending.matches(2, 'take')).toBe(false);
});
