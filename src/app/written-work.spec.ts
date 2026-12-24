import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import { DexieWrittenDrafts } from './infrastructure/written-drafts';
import { Submission, WorkTarget, WriteRequest } from './core/domain/written-work';
import { WrittenWorkService } from './core/application/written-work.service';

const target: WorkTarget = {
  group: 'g',
  assignment: 'a',
  student: 's',
  teacher: 't',
  teacherEpoch: 0,
  joinedAt: 1,
  revision: 1,
};
const partial: WriteRequest = {
  ...target,
  requestId: 'first',
  lines: [{ taskId: 'id', text: 'ә ө ү һ җ ң' }],
};
const sent: Submission = { ...target, submittedAt: 3, answers: partial.lines, comments: [] };
it('сохраняет ввод при смене преподавателя, требует подтвердить нового адресата', async () => {
  const drafts = new DexieWrittenDrafts();
  await drafts.save({ ...partial, assignment: 'transfer' });
  const remote = { get: vi.fn(), submit: vi.fn(), comment: vi.fn() };
  const service = new WrittenWorkService(remote, drafts);
  const current = { ...target, assignment: 'transfer', teacher: 'new', teacherEpoch: 1 };
  await service.open(current, false, false);
  await service.edit('id', 'Продолжение');
  expect((await drafts.load(current))?.lines[0].text).toBe('Продолжение');
  await service.open(current, false, false);
  expect(service.changedTeacher()).toBe(true);
  await service.send();
  expect(remote.submit).not.toHaveBeenCalled();
  drafts.close();
});

it('восстанавливает только свой черновик и не удаляет более новую версию', async () => {
  const drafts = new DexieWrittenDrafts();
  await drafts.save(partial);
  drafts.close();
  const reopened = new DexieWrittenDrafts();
  expect(await reopened.load(target)).toEqual(partial);
  expect(await reopened.load({ ...target, group: 'other' })).toBeNull();
  expect(await reopened.load({ ...target, student: 'other' })).toBeNull();
  expect(await reopened.load({ ...target, joinedAt: 2 })).toBeNull();
  await reopened.remove(target, 'older-request');
  expect(await reopened.load(target)).toEqual(partial);
  await reopened.remove(target, 'first');
  expect(await reopened.load(target)).toBeNull();
  reopened.close();
});
it('игнорирует запоздалое чтение при смене ученика', async () => {
  let finish!: (s: Submission) => void;
  const first = new Promise<Submission>((resolve) => (finish = resolve));
  const remote = {
    get: vi.fn().mockReturnValueOnce(first).mockResolvedValue(null),
    submit: vi.fn(),
    comment: vi.fn(),
  };
  const service = new WrittenWorkService(remote, new DexieWrittenDrafts());
  const load = service.open(target, true, true);
  await service.open({ ...target, student: 'other' }, true, true);
  finish(sent);
  await load;
  expect(service.submission()).toBeNull();
  expect(service.values()).toEqual({});
});
it('повторяет запрос с тем же ключом после потери сети, очищает только после ответа', async () => {
  const drafts = new DexieWrittenDrafts();
  const remote = {
    get: vi.fn(),
    submit: vi.fn().mockRejectedValueOnce(Error()).mockResolvedValue(sent),
    comment: vi.fn(),
  };
  const service = new WrittenWorkService(remote, drafts);
  await service.open(target, false, false);
  await service.edit('id', 'ә ө ү һ җ ң');
  await service.send();
  expect((await drafts.load(target))?.lines).toEqual(partial.lines);
  await service.send();
  expect(remote.submit.mock.calls[1]).toEqual(remote.submit.mock.calls[0]);
  expect(await drafts.load(target)).toBeNull();
  expect(service.submission()).toEqual(sent);
  drafts.close();
});
it('при повторном открытии после потери ответа удаляет только принятый черновик', async () => {
  const drafts = new DexieWrittenDrafts();
  const place = { ...target, assignment: 'recovery' };
  const remote = {
    get: vi.fn().mockResolvedValue({ ...sent, ...place, submitId: 'received' }),
    submit: vi.fn(),
    comment: vi.fn(),
  };
  const service = new WrittenWorkService(remote, drafts);
  await drafts.save({ ...partial, ...place, requestId: 'received' });
  await service.open(place, false, true);
  expect(await drafts.load(place)).toBeNull();
  await drafts.save({ ...partial, ...place, requestId: 'later' });
  await service.open(place, false, true);
  expect((await drafts.load(place))?.requestId).toBe('later');
  drafts.close();
});
