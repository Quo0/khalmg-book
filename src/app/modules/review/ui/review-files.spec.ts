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
