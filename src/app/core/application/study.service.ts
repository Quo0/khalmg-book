import { Injectable, computed, inject, signal } from '@angular/core';
import {
  ActiveProfile,
  AuthRepository,
  RemoteReviewsRepository,
  GroupsRepository,
  ProgressRepository,
  Profile,
  Classroom,
  Assignment,
  emptyClass,
  Summary,
  taskKey,
} from '../domain/cloud';
import {
  Journal,
  Change,
  StudyScheduler,
  Direction,
  buildQueue,
  assignmentCredit,
  project,
  parseBackup,
} from '../../modules/training/domain/study';
import { Entry, catalog } from '../../modules/books/domain/book';
import { colors } from '../../modules/books/domain/colors';
import { requiresSubmission } from '../domain/assignments';
import { currentScore } from '../domain/written-work';

const id = () => crypto.randomUUID();
export function parse<T>(v: string | undefined, fallback: T): T {
  try {
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
export interface Note {
  page: number;
  text: string;
  question: boolean;
  word?: string;
}
@Injectable({ providedIn: 'root' })
export class StudyService {
  private journal = inject(Journal);
  private active = inject(ActiveProfile);
  readonly scheduler = inject(StudyScheduler);
  readonly auth = inject(AuthRepository);
  private remote = inject(RemoteReviewsRepository);
  readonly groups = inject(GroupsRepository);
  private reports = inject(ProgressRepository, { optional: true });
  readonly user = signal<Profile | null>(null);
  readonly classroom = signal<Classroom>(emptyClass());
  readonly ready = signal(false);
  readonly message = signal('');
  readonly online = signal(navigator.onLine);
  readonly syncing = signal(false);
  readonly syncIssue = signal('');
  readonly todo = signal(0);
  readonly now = signal(Date.now());
  readonly state = signal(project([], this.scheduler));
  readonly fields = computed(() => this.state().fields);
  readonly page = computed(() => Number(this.fields()['position'] ?? 24));
  readonly favorites = computed(() =>
    Object.keys(this.fields())
      .filter((k) => k.startsWith('fav:') && this.fields()[k] === '1')
      .map((k) => k.slice(4)),
  );
  readonly notes = computed(() =>
    Object.entries(this.fields())
      .filter(([k, v]) => k.startsWith('note:') && v)
      .map(([key, v]) => ({ ...parse<Note>(v, { text: '', page: 24, question: false }), key }))
      .reverse(),
  );
  readonly retention = computed(() => Number(this.fields()['retention']) || 0.9);
  readonly limit = computed(() => Math.max(1, Math.min(50, Number(this.fields()['limit']) || 5)));
  readonly custom = computed(() =>
    Object.entries(this.fields())
      .filter(([k, v]) => k.startsWith('custom:') && v)
      .map(([, v]) => parse<Entry | null>(v, null))
      .filter((w): w is Entry => !!w),
  );
  readonly words = computed(() => [...catalog, ...this.custom()]);
  readonly trainingWords = computed(() => [...this.words(), ...colors]);
  readonly myWork = computed(() =>
    this.user()?.local
      ? Object.entries(this.fields())
          .filter(([k, v]) => k.startsWith('plan:') && v)
          .map(([, v]) => parse<Assignment | null>(v, null))
          .filter((a): a is Assignment => !!a)
      : this.classroom()
          .work.filter((a) =>
            this.classroom()
              .groups.find((g) => g.id === a.group)
              ?.members.some((m) => m.id === this.user()?.id),
          )
          .sort((a, b) => a.deadline.localeCompare(b.deadline)),
  );
  readonly enrolled = computed(() => [
    ...new Set([
      ...this.myWork().flatMap((a) => a.words),
      ...this.words()
        .filter((w) => w.lesson === 1 || !w.lesson || this.fields()['learn:' + w.lesson] === '1')
        .map((w) => w.id),
      ...Object.keys(this.state().cards).map((k) => k.slice(0, -2)),
    ]),
  ]);
  readonly queue = computed(() => this.plan(this.enrolled(), 'both', false));
  private timer?: ReturnType<typeof setTimeout>;
  private syncRequested = false;

  private chan =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('khalmg-journal') : null;
  constructor() {
    this.chan?.addEventListener('message', (e) => {
      if (e.data === this.user()?.id) void this.refresh();
    });
    window.addEventListener('offline', () => this.online.set(false));
    window.addEventListener('online', () => {
      this.online.set(true);
      void this.sync();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        this.now.set(Date.now());
        void this.sync();
      }
    });
    setInterval(() => {
      this.now.set(Date.now());
      if (!document.hidden) void this.sync();
    }, 60000);
    void this.init();
  }
  private async init() {
    try {
      await this.scheduler.ready;
      const user = await this.auth.current(() => {
        // Firebase authentication is shared across tabs. Close this session on any UID change.
        this.ready.set(false);
        this.user.set(null);
        this.classroom.set(emptyClass());
        this.state.set(project([], this.scheduler));
        // Keep a pending invitation when switching accounts.
        if (
          location.pathname === '/group' &&
          /(?:^|[#?&])(invite|setup)=/.test(location.hash + location.search)
        )
          location.reload();
        else location.replace('/');
      });
      this.user.set(user);
      if (user) {
        this.active.set(user);
        this.classroom.set(parse(localStorage.getItem('class:' + user.id) ?? '', emptyClass()));
        const recovery = Object.keys(localStorage).filter((k) =>
          k.startsWith('pending:' + user.id + ':'),
        );
        for (const key of recovery) {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          await this.journal.merge(user.id, parseBackup(raw), this.scheduler, true);
          localStorage.removeItem(key);
        }
        await this.refresh();
        void this.sync();
      }
    } catch (e) {
      this.fail(e);
    } finally {
      this.ready.set(true);
    }
  }
  async refresh() {
    const owner = this.user()?.id;
    if (!owner) return;
    this.state.set(project(await this.journal.list(owner), this.scheduler));
    this.todo.set((await this.journal.pending(owner)).length);
  }
  flash(text: string) {
    this.message.set(text);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.message.set(''), 4000);
  }
  fail(e: unknown) {
    this.flash(e instanceof Error ? e.message : 'Не удалось сохранить изменения');
  }
  async run(fn: () => Promise<unknown>) {
    try {
      await fn();
    } catch (e) {
      this.fail(e);
    }
  }
  async save(changes: Change[]) {
    const owner = this.user()!.id;
    // A navigation can interrupt even the first IndexedDB request.
    const key = 'pending:' + owner + ':' + id();
    let recorded = false;
    if (changes.length === 1) {
      try {
        localStorage.setItem(key, JSON.stringify({ format: 'khalmg.v1', changes }));
        recorded = true;
      } catch {
        /* IndexedDB may still have space */
      }
    }
    this.state.set(await this.journal.merge(owner, changes, this.scheduler, true));
    if (recorded) localStorage.removeItem(key);
    this.chan?.postMessage(owner);
    this.now.set(Date.now());
    void this.sync();
  }
  async put(key: string, value: string) {
    await this.save([{ id: id(), type: 'put', key, value, at: Date.now() }]);
  }
  async toggle(key: string) {
    const was = this.favorites().includes(key);
    await this.put('fav:' + key, was ? '' : '1');
    this.flash(was ? 'Удалено из избранного' : 'В избранном');
  }
  async addNote(note: Note, key = 'note:' + id()) {
    if (!note.text.trim()) return;
    await this.put(key, JSON.stringify(note));
    this.flash(note.question ? 'Вопрос сохранён для себя' : 'Заметка сохранена');
  }
  async grade(key: string, grade: number, at: number, work?: Assignment) {
    const eventId = id();
    await this.save([
      {
        id: eventId,
        type: 'review',
        key,
        grade,
        at,
        retention: this.retention(),
        ...(work ? { assignment: work.group + ':' + work.id } : {}),
      },
    ]);
    return eventId;
  }
  async correctChoice(a: Assignment, word: string, side: string) {
    const key = 'quiz:' + a.group + ':' + a.id + ':' + word + ':' + side;
    if (!this.fields()[key]) await this.put(key, '1');
  }
  async undo(eventId: string) {
    await this.save([{ id: id(), type: 'undo', key: eventId, at: Date.now() }]);
  }
  plan(ids: string[], direction: Direction, free: boolean) {
    return buildQueue(ids, this.state(), this.now(), this.limit(), direction, free);
  }
  progress(a: Assignment): Summary {
    const student = this.user()!.id;
    const data = this.classroom();
    const member =
      a.written && data.groups.find((g) => g.id === a.group)?.members.find((m) => m.id === student);
    const score =
      member &&
      currentScore(
        a,
        member,
        data.scores.find(
          (s) => s.student === student && s.assignment === a.id && s.group === a.group,
        ),
      );
    const written = score?.written;
    return {
      assignment: a.id,
      revision: a.revision ?? 0,
      student,
      ...(written && { written }),
      count: a.words.filter((w) => assignmentCredit(this.state(), a, w)).length,
      tasks: a.tasks
        .map((_, i) => i)
        .filter((i) =>
          requiresSubmission(a, i) ? !!written : this.fields()[taskKey(a, i)] === '1',
        ),
    };
  }
  async sync() {
    const u = this.user();
    if (!u || u.local) return;
    if (this.syncing()) {
      this.syncRequested = true;
      return;
    }
    this.syncing.set(true);
    try {
      const pending = await this.journal.pending(u.id);
      this.todo.set(pending.length);
      if (!navigator.onLine) return;
      const incoming = await this.remote.exchange(u.id, pending);
      if (incoming.changes.length)
        this.state.set(await this.journal.merge(u.id, incoming.changes, this.scheduler, false));
      incoming.confirm();
      await this.journal.ack(
        u.id,
        pending.map((e) => e.id),
      );
      this.todo.set((await this.journal.pending(u.id)).length);
      const next = await this.groups.load(u);
      this.classroom.set(next);
      localStorage.setItem('class:' + u.id, JSON.stringify(next));
      for (const a of this.myWork()) {
        const p = this.progress(a),
          prev = next.scores.find(
            (r) => r.group === a.group && r.assignment === a.id && r.student === u.id,
          );
        if (
          !prev ||
          prev.pending ||
          prev.revision !== p.revision ||
          prev.count !== p.count ||
          prev.tasks.join() !== p.tasks.join()
        )
          await this.reports!.report(a.group, p);
      }
      this.online.set(true);
      this.syncIssue.set('');
    } catch (e) {
      const code = String((e as { code?: string })?.code || '');
      if (/permission-denied|unauthenticated|user-disabled|user-token-expired/.test(code)) {
        localStorage.removeItem('class:' + u.id);
        this.classroom.set(emptyClass());
        await this.auth.logout();
        return;
      }
      this.syncIssue.set('Изменения на устройстве. Проверьте подключение и доступ.');
    } finally {
      this.syncing.set(false);
      if (this.syncRequested) {
        this.syncRequested = false;
        void this.sync();
      }
    }
  }
  async backup() {
    const obj = { format: 'khalmg.v1', changes: await this.journal.list(this.user()!.id) };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }));
    a.download = 'khalmg-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async restore(f: File) {
    await this.save(parseBackup(await f.text()));
    this.flash('История объединена');
  }
}
