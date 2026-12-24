import { signal } from '@angular/core';
import {
  Submission,
  WorkTarget,
  WriteRequest,
  WrittenDrafts,
  WrittenWorkRepository,
} from '../domain/written-work';

// One instance per open work. Reopening for a different target invalidates outstanding requests.
export class WrittenWorkService {
  readonly submission = signal<Submission | null>(null);
  readonly values = signal<Record<string, string>>({});
  readonly clips = signal(new Map<string, Blob>());
  readonly busy = signal(false);
  readonly message = signal('');
  readonly changedTeacher = signal(false);
  readonly dirty = signal(false);
  private target?: WorkTarget;
  private draftTarget?: WorkTarget;
  private teacher = false;
  private requestId = '';
  private saving = Promise.resolve();
  constructor(
    private remote: WrittenWorkRepository,
    private drafts: WrittenDrafts,
  ) {}

  close() {
    this.target = undefined;
    this.draftTarget = undefined;
    this.submission.set(null);
    this.values.set({});
    this.clips.set(new Map());
    this.busy.set(false);
    this.message.set('');
    this.changedTeacher.set(false);
    this.dirty.set(false);
  }
  async open(target: WorkTarget, teacher: boolean, submitted: boolean) {
    this.close();
    this.target = target;
    this.teacher = teacher;
    this.requestId = crypto.randomUUID();
    this.busy.set(true);
    try {
      if (submitted || teacher) {
        const row = await this.remote.get(target);
        if (!teacher && row?.submitId)
          await this.drafts.remove(target, row.submitId).catch(() => undefined);
        if (target !== this.target) return;
        this.submission.set(row);
        if (!row) this.message.set('Работа недоступна.');
      } else {
        await this.saving;
        const draft = await this.drafts.load(target);
        if (target !== this.target || !draft) return;
        this.changedTeacher.set(
          draft.teacher !== target.teacher || draft.teacherEpoch !== target.teacherEpoch,
        );
        if (this.changedTeacher())
          this.draftTarget = {
            ...target,
            teacher: draft.teacher,
            teacherEpoch: draft.teacherEpoch,
          };
        this.values.set(Object.fromEntries(draft.lines.map((l) => [l.taskId, l.text])));
        this.clips.set(new Map(draft.clips?.map((c) => [c.taskId, c.blob])));
        this.requestId = draft.requestId;
        this.message.set('Черновик на этом устройстве');
      }
    } catch {
      if (target === this.target)
        this.message.set(
          submitted || teacher
            ? 'Не удалось открыть работу. Проверьте подключение и доступ.'
            : 'Не удалось открыть черновик.',
        );
    } finally {
      if (target === this.target) this.busy.set(false);
    }
  }

  private request(target: WorkTarget): WriteRequest {
    return {
      ...target,
      requestId: this.requestId,
      ...(this.clips().size && {
        clips: Array.from(this.clips(), ([taskId, blob]) => ({ taskId, blob })),
      }),
      lines: Object.entries(this.values())
        .filter(([, v]) => v.trim())
        .map(([taskId, text]) => ({ taskId, text })),
    };
  }
  edit(taskId: string, text: string) {
    const target = this.target;
    if (!target || this.busy()) return;
    this.values.update((v) => ({ ...v, [taskId]: text }));
    return this.save(target);
  }
  record(taskId: string, blob: Blob | null, preview = false) {
    if (this.busy() || this.teacher || (!this.target && !preview)) return;
    const clips = new Map(this.clips());
    if (blob) clips.set(taskId, blob);
    else clips.delete(taskId);
    this.clips.set(clips);
    if (!preview && this.target) return this.save(this.target);
    return;
  }
  private save(target: WorkTarget) {
    this.requestId = crypto.randomUUID();
    this.message.set('');
    this.dirty.set(true);
    if (this.teacher) return;
    // Keep the original recipient until the learner explicitly approves the transfer.
    const draft = this.request(
      this.changedTeacher() && this.draftTarget ? this.draftTarget : target,
    );
    this.saving = this.saving
      .then(() => this.drafts.save(draft))
      .then(() => {
        if (this.target === target && draft.requestId === this.requestId) {
          this.message.set('Черновик на этом устройстве');
          this.dirty.set(false);
        }
      })
      .catch(() => {
        if (this.target === target)
          this.message.set('Не удалось сохранить черновик на устройстве.');
      });
    return this.saving;
  }
  async send(revision?: number): Promise<boolean> {
    const target = this.target;
    if (!target || this.busy() || this.changedTeacher()) return false;
    const request = this.request({ ...target, revision: revision ?? target.revision });
    const teacher = this.teacher;
    this.busy.set(true);
    this.message.set('');
    try {
      await this.saving;
      if (this.target !== target) return false;
      const row = teacher ? await this.remote.comment(request) : await this.remote.submit(request);
      if (!teacher) await this.drafts.remove(target, request.requestId).catch(() => undefined);
      if (this.target !== target) return false;
      this.submission.set(row);
      this.values.set({});
      this.clips.set(new Map());
      this.dirty.set(false);
      return true;
    } catch (e) {
      if (this.target !== target) return false;
      const code = String((e as { code?: string }).code);
      this.message.set(
        code.endsWith('already-exists')
          ? 'Уже отправлено с другого устройства. Обновите задание.'
          : code.endsWith('invalid-argument')
            ? 'Проверьте ответы и формат записей. При необходимости запишите голос заново.'
            : code.endsWith('aborted') || code.endsWith('permission-denied')
              ? 'Задание или доступ изменились. Обновите страницу.'
              : 'Отправка не подтверждена. Проверьте соединение и повторите.',
      );
      return false;
    } finally {
      if (this.target === target) this.busy.set(false);
    }
  }
}
