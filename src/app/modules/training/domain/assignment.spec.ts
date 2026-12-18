import { describe, it, expect } from 'vitest';
import {
  project,
  creditedIn,
  parseBackup,
  StudyScheduler,
  Change,
  assignmentCredit,
  assignmentQueue,
  buildQueue,
} from './study';
const scheduler: StudyScheduler = {
  ready: Promise.resolve(),
  next: () => ({ state: null, due: 123, reps: 1 }),
};
const card: Change = {
  id: 'review',
  type: 'review',
  grade: 3,
  at: 1,
  key: 'word:k',
  assignment: 'one:hw',
};
const quiz: Change = { id: 'choice', type: 'put', key: 'quiz:one:hw:word:r', value: '1', at: 2 };
describe('Зачёт задания', () => {
  it('показывает незачтённые стороны без личного лимита, включая слова из других заданий', () => {
    const a = { group: 'one', id: 'hw', words: ['word', 'new'], direction: 'both' as const };
    const state = project([card], scheduler);
    expect(buildQueue(['word', 'new'], state, 2, 1, 'k', false)).toEqual([]);
    expect(assignmentQueue(state, a)).toEqual(['new:k', 'word:r', 'new:r']);
    expect(assignmentQueue(state, { ...a, id: 'other', direction: 'k' })).toEqual([
      'word:k',
      'new:k',
    ]);
    expect(assignmentQueue(state, { ...a, group: 'two', direction: 'k' })).toEqual([
      'word:k',
      'new:k',
    ]);
    expect(assignmentQueue(project([card, quiz], scheduler), a)).toEqual(['new:k', 'new:r']);
    expect(
      assignmentQueue(
        project([card, quiz, { id: 'undo', type: 'undo', key: card.id, at: 3 }], scheduler),
        a,
      ),
    ).toEqual(['word:k', 'new:k', 'new:r']);
  });
  it('в личном плане объединяет прежнюю оценку и выбор ответа в другую сторону', () => {
    const a = { group: 'local', id: 'hw', words: ['word'], direction: 'both' as const };
    const state = project(
      [
        { ...card, assignment: undefined },
        { ...quiz, key: 'quiz:local:hw:word:r' },
      ],
      scheduler,
    );
    expect(assignmentCredit(state, a, 'word')).toBe(true);
    expect(assignmentQueue(state, a)).toEqual([]);
    expect(assignmentQueue(state, { ...a, group: 'one' })).toEqual(['word:k', 'word:r']);
  });
  it('не учитывает личные ответы и другие группы', () => {
    const state = project(
      [card, { ...card, id: 'personal', assignment: undefined, key: 'word:r' }],
      scheduler,
    );
    expect(creditedIn(state, 'one:hw', 'word', 'k')).toBe(true);
    expect(creditedIn(state, 'two:hw', 'word', 'k')).toBe(false);
    expect(creditedIn(state, 'one:hw', 'word', 'both')).toBe(false);
  });
  it('объединяет два режима, повторная синхронизация и отмена безопасны', () => {
    const events = parseBackup(
      JSON.stringify({ format: 'khalmg.v1', changes: [card, quiz, card, quiz] }),
    );
    const state = project(events, scheduler);
    expect(creditedIn(state, 'one:hw', 'word', 'both')).toBe(true);
    expect(Object.keys(state.cards)).toEqual(['word:k']);
    const undone = project(
      [...events, { type: 'undo', id: 'undo', key: 'review', at: 4 }],
      scheduler,
    );
    expect(creditedIn(undone, 'one:hw', 'word', 'both')).toBe(false);
    expect(creditedIn(undone, 'one:hw', 'word', 'r')).toBe(true);
  });
});
