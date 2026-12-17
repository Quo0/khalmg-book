import { describe, it, expect } from 'vitest';
import { project, creditedIn, parseBackup, StudyScheduler, Change } from './study';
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
