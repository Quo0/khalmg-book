import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { DexieQuestionOutbox } from './infrastructure/question-outbox';
import { QuestionsRepository, QueuedQuestion, targetFor } from './core/domain/questions';
import { deliverQuestions } from './core/application/questions.service';

const group = {
  id: 'g',
  title: 'Группа',
  teacher: 't',
  members: [{ id: 's', name: 'Ученик', joinedAt: 5 }],
};
const item: QueuedQuestion = {
  owner: 's',
  id: '1',
  at: 10,
  title: group.title,
  recipient: 'Учитель',
  target: targetFor(group, 's', 'private')!,
  page: 25,
  text: 'Ө?',
};
function repository(send: QuestionsRepository['send']): QuestionsRepository {
  return { send, open: vi.fn(), list: vi.fn(), hide: vi.fn(), read: vi.fn() };
}
describe('Отправка вопросов', () => {
  it('привязывает адресата к членству и назначению, исключая чужие группы', () => {
    expect(targetFor(group, 't', 'group')).toBeUndefined();
    expect(targetFor(group, 'outsider', 'private')).toBeUndefined();
    expect(targetFor({ ...group, teacherEpoch: 2 }, 's', 'group')).toMatchObject({
      teacherEpoch: 2,
      joinedAt: 5,
      visibility: 'group',
    });
  });
  it('сохраняет порядок и ID после перезапуска и сетевой ошибки, не смешивает профили', async () => {
    const first = new DexieQuestionOutbox();
    await first.add(item);
    await first.add({ ...item, id: '2', at: 11 });
    await first.add({ ...item, owner: 'other' });
    first.close();
    const db = new DexieQuestionOutbox();
    const send = vi
      .fn()
      .mockRejectedValueOnce({ code: 'functions/unavailable' })
      .mockResolvedValue('thread');
    const run = () => deliverQuestions('s', db, repository(send), () => true);
    await expect(run()).rejects.toMatchObject({ code: 'functions/unavailable' });
    expect(await db.list('s')).toHaveLength(2);
    await run();
    expect(send.mock.calls.map(([m]) => m.id)).toEqual(['1', '1', '2']);
    expect(await db.list('s')).toHaveLength(0);
    expect(await db.list('other')).toHaveLength(1);
    await db.remove('other', '1');
    db.close();
  });
  it('останавливает отправку при смене адресата и не повторяет её в фоне', async () => {
    const db = new DexieQuestionOutbox();
    await db.add(item);
    const send = vi.fn().mockRejectedValue({ code: 'functions/permission-denied' });
    await deliverQuestions('s', db, repository(send), () => false);
    expect(send).not.toHaveBeenCalled();
    for (let i = 0; i < 2; i++) await deliverQuestions('s', db, repository(send), () => true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(await db.list('s')).toEqual([{ ...item, stopped: true }]);
    await db.remove('s', '1');
    db.close();
  });
});
