import { computed, effect, inject, Injectable, resource, signal, untracked } from '@angular/core';
import {
  CardReviewsRepository,
  CardReview,
  ReviewDraft,
  needsReview,
} from '../domain/card-reviews';
import { StudyService } from './study.service';
import { Workspace } from './workspace';
import { canTeach } from '../domain/cloud';

// Scope to the open review screen. No background reads for students or other pages.
@Injectable()
export class ReviewCoverage {
  private readonly repository = inject(CardReviewsRepository);
  private readonly study = inject(StudyService);
  private readonly workspace = inject(Workspace);
  readonly pending = signal('');
  readonly error = signal('');
  readonly checked = resource({
    params: () =>
      this.study.online() && (this.workspace.admin() || this.workspace.teacher())
        ? { user: this.study.user()?.id, admin: this.workspace.admin() }
        : undefined,
    loader: async ({ params }) => new Set(await this.repository.coverage(params.admin)),
  });
  async toggle(id: string) {
    if (this.pending() || !this.checked.hasValue() || !this.workspace.teacher()) return;
    const user = this.study.user()?.id;
    const checked = !this.checked.value().has(id);
    this.error.set('');
    this.pending.set(id);
    try {
      await this.repository.check(id, checked);
      if (this.study.user()?.id === user && this.checked.hasValue()) {
        const next = new Set(this.checked.value());
        if (checked) next.add(id);
        else next.delete(id);
        this.checked.set(next);
      }
    } catch {
      this.error.set('Не удалось сохранить отметку. Повторите попытку.');
    } finally {
      this.pending.set('');
    }
  }
}

@Injectable({ providedIn: 'root' })
export class CardReviewsService {
  private readonly repository = inject(CardReviewsRepository, { optional: true });
  private readonly study = inject(StudyService);
  private readonly workspace = inject(Workspace);
  private readonly scope = computed(() =>
    canTeach(this.study.user()) && !this.workspace.student() && this.repository
      ? this.study.user()?.id + '-' + this.workspace.mode()
      : '',
  );
  readonly items = signal<CardReview[]>([]);
  readonly error = signal('');
  readonly loading = signal(false);
  readonly count = computed(
    () => this.items().filter((t) => needsReview(t, this.workspace.admin())).length,
  );
  private serial = 0;
  constructor() {
    effect(() => {
      this.scope();
      this.serial++;
      this.items.set([]);
      this.error.set('');
      this.loading.set(false);
    });
    effect(() => {
      if (this.study.online() && !this.study.syncing() && this.scope() && this.study.classroom())
        untracked(() => void this.refresh());
    });
  }
  async refresh() {
    if (!this.scope() || !this.repository || !this.study.online()) return;
    const token = ++this.serial;
    this.loading.set(true);
    this.error.set('');
    try {
      const items = await this.repository.list(this.workspace.admin());
      if (this.serial === token) this.items.set(items);
    } catch {
      if (this.serial === token)
        this.error.set('Не удалось загрузить обращения. Попробуйте обновить список.');
    } finally {
      if (this.serial === token) this.loading.set(false);
    }
  }
  async send(data: ReviewDraft, files: File[] = []) {
    if (!this.repository || !this.scope() || !this.study.online())
      throw Error('Подключитесь к сети в кабинете преподавателя.');
    const id = await this.repository.send(data, files);
    await this.refresh();
    return id;
  }
  async purge(t: CardReview) {
    if (!this.repository || !this.workspace.admin()) throw Error('Нет доступа');
    await this.repository.purgeAudio(t.id, t.version);
    await this.refresh();
  }
  async read(item: CardReview) {
    if (!item.unread || this.workspace.admin() || !this.repository) return;
    await this.repository.read(item);
    this.items.update((list) =>
      list.map((t) =>
        t.id === item.id && t.version === item.version ? { ...t, unread: false } : t,
      ),
    );
  }
}
export function reviewError(error: unknown) {
  return error instanceof Error && /[а-яё]/i.test(error.message)
    ? error.message
    : 'Не удалось отправить обращение. Проверьте соединение и повторите попытку.';
}
