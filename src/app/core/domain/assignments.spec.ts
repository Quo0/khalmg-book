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
it('письменные пункты получают ключи своей выдачи даже при совпадении текста', () => {
  expect(plan.splitPrompts('Утро. Вечер.\r\n  \nЧай.')).toEqual(['Утро. Вечер.', 'Чай.']);
  expect(plan.requiresSubmission(draft, 0)).toBe(false);
  const mixed = {
    ...draft,
    tasks: ['Читать', 'Я дома.', 'Я дома.'],
    taskIds: ['x', 'y', 'z'],
    written: { instruction: 'Переведите', taskIds: ['y', 'z'] },
  };
  const copy = plan.issue(mixed, 'b', '2027-01-02');
  expect(copy.written?.taskIds).toEqual(copy.taskIds!.slice(1));
  expect(copy.written?.taskIds).not.toContain('y');
  expect(plan.requiresSubmission(copy, 1)).toBe(true);
  expect(plan.writtenChanged(mixed, { ...mixed, taskIds: ['x', 'z', 'y'] })).toBe(false);
  expect(plan.writtenChanged(mixed, { ...mixed, written: undefined })).toBe(true);
  expect(plan.ready({ ...mixed, written: { ...mixed.written, instruction: ' ' } })).toBe(false);
});
it('сохраняет прежние номера уроков и выбор слов при добавлении другого урока', () => {
  expect(plan.lessonLabel({ ...draft, lessons: undefined })).toBe('Урок 1');
  expect(plan.lessonLabel(draft)).toBe('Уроки 1, 3');
  expect(plan.toggleLesson(['one', 'old'], ['one', 'two'])).toEqual(['one', 'old', 'two']);
  expect(plan.toggleLesson(['one', 'old', 'two'], ['one', 'two'])).toEqual(['old']);
});

it('задачи при выдаче сохраняют порядок, тип и связи, получают новые ключи', () => {
  const a = {
    ...draft,
    ...plan.questionContent([
      {
        id: 'a',
        title: 'Переведите',
        blocks: [
          { id: 'w', kind: 'written', text: 'Привет' },
          { id: 'c', kind: 'check', text: 'Сверьте' },
        ],
      },
      { id: 'b', title: 'Прочитайте', blocks: [{ id: 'v', kind: 'audio', text: 'Привет' }] },
    ]),
  };
  expect(plan.ready(a)).toBe(true);
  expect(a.written?.taskIds).toEqual(['w', 'v']);
  const copy = plan.issue(a, 'b', '2027-02-02');
  expect(copy.sections![0].id).not.toBe('a');
  expect(copy.sections!.flatMap((s) => s.blocks.map((b) => b.id))).toEqual(copy.taskIds);
  expect(copy.written?.taskIds).toEqual([copy.taskIds![0], copy.taskIds![2]]);
  expect(plan.sectionsOf(copy)[1].blocks[0]).toMatchObject({
    kind: 'audio',
    text: 'Привет',
    index: 2,
  });
  const sections = plan.sectionsOf(a);
  expect(plan.writtenChanged(a, { ...a, ...plan.questionContent([...sections].reverse()) })).toBe(
    false,
  );
  sections[1].blocks[0].kind = 'written';
  expect(plan.writtenChanged(a, { ...a, ...plan.questionContent(sections) })).toBe(true);
  sections[0].title = '  ';
  expect(plan.ready({ ...a, ...plan.questionContent(sections) })).toBe(false);
  expect(plan.ready({ ...a, sections: a.sections!.slice(1) })).toBe(false);
  expect(plan.ready({ ...a, written: undefined })).toBe(false);
  expect(plan.sectionsOf(draft)[0].blocks[0].kind).toBe('check');
});
