import { expect, it } from 'vitest';
import { Assignment } from './cloud';
import * as plan from './assignments';

const draft: Assignment = {
  group: 'a',
  id: 'original',
  lesson: 1,
  lessons: [1, 3],
  title: 'День 1',
  deadline: '',
  direction: 'both',
  words: ['a', 'b'],
  tasks: ['Прочитать'],
  taskIds: ['x'],
  materialIds: ['file-a'],
};
it('проверка черновика использует материалы и озвучку целевой группы, как при выдаче', () => {
  const preview = plan.previewAssignment(draft, 'b');
  expect(preview.group).toBe('b');
  expect(preview.materialIds).toEqual(plan.issue(draft, 'b', '').materialIds);
  expect(plan.previewAssignment(draft, 'a').materialIds).toEqual(['file-a']);
  expect(draft.group).toBe('a');
});
it('каждая выдача независима от черновика и закрытых материалов другой группы', () => {
  const first = plan.issue(draft, 'a', '2027-01-02');
  const second = plan.issue(draft, 'b', '2027-01-04');
  expect(first.id).not.toBe(second.id);
  expect(first.id).not.toBe('original');
  first.words.pop();
  expect(first.materialIds).toEqual(['file-a']);
  expect(second).toMatchObject({
    group: 'b',
    deadline: '2027-01-04',
    lessons: [1, 3],
    words: ['a', 'b'],
    materialIds: [],
  });
  expect(draft.deadline).toBe('');
  expect(draft.words).toHaveLength(2);
});
it('сохраняет прежние номера уроков и выбор слов при добавлении другого урока', () => {
  expect(plan.lessonLabel({ ...draft, lessons: undefined })).toBe('Урок 1');
  expect(plan.lessonLabel(draft)).toBe('Уроки 1, 3');
  expect(plan.toggleLesson(['one', 'old'], ['one', 'two'])).toEqual(['one', 'old', 'two']);
  expect(plan.toggleLesson(['one', 'old', 'two'], ['one', 'two'])).toEqual(['old']);
});
