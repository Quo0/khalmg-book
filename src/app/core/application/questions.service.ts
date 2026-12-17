import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { StudyService } from './study.service';
import {
  Discussion,
  QuestionOutbox,
  QuestionsRepository,
  QuestionThread,
  QueuedQuestion,
} from '../domain/questions';

function rejected(error: unknown) {
  return /permission-denied|invalid-argument|failed-precondition|not-found/.test(
    String((error as { code?: string })?.code ?? ''),
  );
}

// Persist until a receipt is confirmed. A transient failure must not reorder replies.
export async function deliverQuestions(
  owner: string,
  outbox: QuestionOutbox,
  remote: QuestionsRepository,
  valid: () => boolean,
) {
  for (const item of await outbox.list(owner)) {
    if (!valid()) return;
    if (item.stopped) continue;
    try {
      await remote.send(item);
      await outbox.remove(owner, item.id);
    } catch (error) {
      if (!rejected(error)) throw error;
      await outbox.stop(owner, item.id);
    }
  }
}

@Injectable({ providedIn: 'root' })
export class QuestionsService {
  private study = inject(StudyService);
  private remote = inject(QuestionsRepository, { optional: true });
  private outbox = inject(QuestionOutbox);
  readonly threads = signal<QuestionThread[]>([]);
  readonly queue = signal<QueuedQuestion[]>([]);
  readonly unread = computed(() => this.threads().filter((t) => t.unread));
  readonly current = signal<Discussion | null>(null);
  readonly issue = signal('');
  readonly busy = signal(false);
  readonly loaded = signal(false);
  readonly groups = computed(() => {
    const owner = this.study.user()?.id;
    return this.study
      .classroom()
      .groups.filter((g) => g.teacher !== owner && g.members.some((m) => m.id === owner));
  });
  private selected = '';
  private running?: Promise<void>;
  private again = false;

  constructor() {
    effect((onCleanup) => {
      const profile = this.study.user();
      if (!profile || profile.local || !this.remote) return;
      const refresh = () => {
        if (!document.hidden) void this.refresh();
      };
      untracked(() => void this.refresh());
      const timer = setInterval(refresh, 60000);
      window.addEventListener('online', refresh);
      document.addEventListener('visibilitychange', refresh);
      onCleanup(() => {
        clearInterval(timer);
        window.removeEventListener('online', refresh);
        document.removeEventListener('visibilitychange', refresh);
        this.threads.set([]);
        this.queue.set([]);
        this.current.set(null);
        this.loaded.set(false);
        this.issue.set('');
        this.selected = '';
      });
    });
  }

  async enqueue(data: Omit<QueuedQuestion, 'id' | 'owner' | 'at' | 'stopped'>) {
    const owner = this.study.user()?.id;
    if (!owner || !this.remote || !data.text.trim() || data.text.length > 4000)
      throw Error('Проверьте текст сообщения');
    const item = {
      ...data,
      id: crypto.randomUUID(),
      owner,
      at: Date.now(),
      text: data.text.trim(),
    };
    await this.outbox.add(item);
    if (this.study.user()?.id !== owner) return;
    this.queue.update((items) => [...items, item]);
    this.study.flash(navigator.onLine ? 'Отправляем…' : 'В очереди · отправим при подключении');
    void this.refresh();
  }

  async discard(item: QueuedQuestion) {
    if (!item.stopped || item.owner !== this.study.user()?.id) return;
    await this.outbox.remove(item.owner, item.id);
    this.queue.update((items) => items.filter((row) => row.id !== item.id));
  }
  select(id: string) {
    this.selected = id;
    this.current.set(null);
    if (id) void this.refresh();
  }
  async hide(id: string) {
    if (!this.remote || !navigator.onLine) throw Error('Для снятия публикации нужна сеть');
    await this.remote.hide(id);
    await this.refresh();
  }
  refresh(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.sync().finally(() => {
      this.running = undefined;
      if (this.again) {
        this.again = false;
        return this.refresh();
      }
      return;
    });
    return this.running;
  }

  private async sync() {
    const profile = this.study.user();
    if (!this.remote || !profile || profile.local) return;
    const valid = () => this.study.user()?.id === profile.id;
    this.busy.set(true);
    this.issue.set('');
    try {
      const queued = await this.outbox.list(profile.id);
      if (!valid()) return;
      this.queue.set(queued);
      if (!navigator.onLine) return;
      const sending = queued.filter((row) => !row.stopped);
      if (sending.length) {
        try {
          await deliverQuestions(profile.id, this.outbox, this.remote, valid);
        } finally {
          const left = await this.outbox.list(profile.id);
          if (valid()) {
            this.queue.set(left);
            const remaining = left.filter((row) => sending.some((item) => item.id === row.id));
            if (remaining.some((row) => row.stopped))
              this.study.flash('Отправка остановлена. Проверьте адресата в разделе «Вопросы»');
            else if (remaining.length) this.study.flash('В очереди · отправим при подключении');
            else
              this.study.flash(
                sending.length > 1
                  ? 'Сообщения отправлены'
                  : sending[0].thread
                    ? 'Сообщение отправлено'
                    : 'Вопрос отправлен',
              );
          }
        }
      }
      if (!valid()) return;
      const threads = await this.remote.list();
      if (!valid()) return;
      this.threads.set(threads);
      this.loaded.set(true);
      const id = this.selected;
      if (!id) return;
      const item = threads.find((t) => t.id === id);
      if (!item) {
        this.current.set(null);
        return;
      }
      const previous = this.current();
      const discussion =
        previous?.thread.id === id && previous.thread.seq === item.seq
          ? { thread: item, messages: previous.messages }
          : await this.remote.open(id);
      if (!valid() || id !== this.selected) return;
      this.current.set(discussion);
      const thread = discussion.thread;
      if (thread.unread && !document.hidden) {
        await this.remote.read(id, thread.seq);
        if (valid())
          this.threads.update((rows) =>
            rows.map((t) => (t.id === id ? { ...thread, unread: false } : t)),
          );
      }
    } catch (error) {
      if (!valid()) return;
      if (rejected(error)) {
        this.current.set(null);
        this.threads.set([]);
        this.issue.set('Вопросы недоступны. Проверьте участие в группе.');
      } else {
        this.issue.set('Не удалось обновить вопросы. Повторим при подключении.');
      }
    } finally {
      this.busy.set(false);
    }
  }
}
