import {
  Component,
  afterNextRender,
  ElementRef,
  Injector,
  computed,
  inject,
  signal,
  resource,
  viewChild,
  input,
  effect,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CardReviewsService, reviewError } from '../../../core/application/card-reviews.service';
import { HelpLink } from '../../../core/ui/help-link';
import {
  CardReview,
  ReviewStatus,
  ReviewAction,
  ReviewResolution,
  needsReview,
  proposedResolution,
  statuses,
  reviewSection,
  reviewLabel,
  ReviewComparison,
} from '../../../core/domain/card-reviews';
import { RemarkDecision } from './remark-decision';
import { LessonCoverage } from './lesson-coverage';
import { ReviewMedia } from './review-media';
import { StudyService } from '../../../core/application/study.service';
import { CardPhotos } from '../../training/application/card-photos';
import { CardPhoto } from '../../training/ui/card-photo';
import { catalog } from '../../books/domain/book';
import { ReviewTransfer } from './review-transfer';
import { ReviewFiles } from './review-files';
import { cardSnapshot } from './snapshot';

type Section = 'all' | ReturnType<typeof reviewSection>;
const tabs = [
  { id: 'all', title: 'Все' },
  { id: 'open', title: 'Открытые' },
  { id: 'closed', title: 'Закрытые' },
  { id: 'published', title: 'В учебнике' },
] as const;

@Component({
  selector: 'kb-review-queue',
  imports: [
    HelpLink,
    FormsModule,
    DatePipe,
    RouterLink,
    CardPhoto,
    ReviewFiles,
    ReviewMedia,
    ReviewTransfer,
    RemarkDecision,
    LessonCoverage,
  ],
  templateUrl: './review-queue.html',
  styleUrl: './review-queue.scss',
})
export class ReviewQueue {
  readonly admin = input(false);
  readonly reviews = inject(CardReviewsService);
  readonly study = inject(StudyService);
  readonly section = signal<Section>('all');
  readonly group = reviewSection;
  readonly label = reviewLabel;
  readonly tabs = computed(() =>
    tabs
      .map((tab) => ({
        ...tab,
        count: this.reviews
          .items()
          .filter((t) => tab.id === 'all' || reviewSection(t.status) === tab.id).length,
      }))
      .filter((tab) => tab.id !== 'published' || tab.count || this.section() === 'published'),
  );
  readonly codes = computed(() =>
    (Object.keys(statuses) as ReviewStatus[]).filter(
      (code) =>
        (this.section() === 'all' || reviewSection(code) === this.section()) &&
        (!this.kind() ||
          code === 'declined' ||
          (this.kind() === 'audio') ===
            ['pending', 'published', 'withdrawn', 'replaced'].includes(code)),
    ),
  );
  chooseSection(section: Section) {
    if (!this.select()) return;
    this.section.set(section);
    this.filter.set('');
    this.kind.set('');
    this.lesson.set(0);
    this.search.set('');
    this.marked.set([]);
  }
  readonly search = signal('');
  readonly expanded = signal(false);
  readonly filter = signal('');
  readonly kind = signal('');
  readonly live = computed(() =>
    this.study.classroom().bookAudio?.find((a) => a.word === this.selected()?.card.id),
  );
  readonly lesson = signal(0);
  readonly lessons = computed(() =>
    [...new Set(this.reviews.items().map((t) => t.card.lesson))].sort((a, b) => a - b),
  );
  readonly marked = signal<string[]>([]);
  readonly selectedItems = computed(() =>
    this.visible().filter(
      (t) => reviewSection(t.status) === 'open' && this.marked().includes(t.id),
    ),
  );
  mark(id: string, checked: boolean) {
    this.marked.update((ids) => (checked ? [...ids, id] : ids.filter((x) => x !== id)));
  }
  readonly visible = computed(() => {
    const query = this.search().trim().toLowerCase().replace(/^№\s*/, '');
    return this.reviews
      .items()
      .filter(
        (t) =>
          (this.section() === 'all' || reviewSection(t.status) === this.section()) &&
          (!this.kind() || t.kind === this.kind()) &&
          (!this.lesson() || t.card.lesson === this.lesson()) &&
          (!this.filter() || this.filter() === t.status) &&
          [
            t.id,
            t.card.word,
            t.card.translation,
            t.name,
            t.category,
            t.context,
            t.suggestion,
            ...t.history.map((h) => h.text),
          ]
            .join(' ')
            .toLowerCase()
            .includes(query),
      )
      .sort((a, b) => this.priority(a) - this.priority(b));
  });
  private priority(t: CardReview) {
    if (needsReview(t, this.admin())) return 0;
    return reviewSection(t.status) === 'open' ? 1 : 2;
  }
  readonly selection = signal(inject(ActivatedRoute).snapshot.queryParamMap.get('id') ?? '');
  readonly selected = computed(() => this.reviews.items().find((t) => t.id === this.selection()));
  private readonly photos = inject(CardPhotos);
  readonly current = resource({
    params: () => this.selected()?.card.id,
    loader: async ({ params }) => {
      const entry = catalog.find((e) => e.id === params);
      return entry ? cardSnapshot(entry, this.photos) : null;
    },
  });
  private readonly injector = inject(Injector);
  private readonly details = viewChild<ElementRef<HTMLElement>>('details');
  private origin?: HTMLElement;
  readonly saving = signal(false);
  readonly error = signal('');
  readonly files = viewChild(ReviewFiles);
  response = '';
  private comparison?: ReviewComparison;
  private compare(t: CardReview) {
    return ReviewComparison.forItem(t, this.live()?.id ?? '');
  }
  readonly missingAudio = computed(
    () =>
      this.admin() &&
      !this.reviews.items().some((t) => t.id === this.selected()?.audioId && !t.removedAt),
  );
  async purge(t: CardReview) {
    if (
      this.saving() ||
      !confirm(
        'Удалить файл без возможности восстановления? В истории останется номер версии. Записи групп сохранятся.',
      )
    )
      return;
    this.saving.set(true);
    try {
      await this.reviews.purge(t);
      this.study.flash('Аудиофайл удалён');
    } catch (e) {
      this.error.set(reviewError(e));
    } finally {
      this.saving.set(false);
    }
  }
  private op = '';
  constructor() {
    void this.reviews.refresh();
    effect(() => {
      const t = this.selected();
      // A teacher may keep the ticket open while the administrator answers.
      // Keep the original comparison for drafts and audio reviews.
      if (
        t &&
        (!this.comparison ||
          (t.kind === 'remark' && !this.response && !this.files()?.files().length))
      )
        this.comparison = this.compare(t);
      if (!t || this.admin()) return;
      if (t.unread)
        void this.reviews
          .read(t)
          .catch(() => this.error.set('Не удалось отметить обращение прочитанным.'));
    });
  }
  select(t?: CardReview, origin?: HTMLElement) {
    if (this.saving()) return false;
    if ((this.response || this.files()?.files().length) && !confirm('Отменить ввод ответа?'))
      return false;
    this.files()?.reset();
    this.selection.set(t?.id ?? '');
    this.response = '';
    this.error.set('');
    this.comparison = t ? this.compare(t) : undefined;
    this.op = crypto.randomUUID();
    if (origin) this.origin = origin;
    afterNextRender(
      () => {
        const target = t ? this.details()?.nativeElement : this.origin;
        if (!target?.isConnected) return;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: t ? 'start' : 'nearest' });
      },
      { injector: this.injector },
    );
    return true;
  }
  async change(t: CardReview, action: ReviewAction, resolution?: ReviewResolution) {
    if (this.saving()) return;
    const before = this.comparison;
    if (!before || !before.matches(t.version, this.compare(t).audio)) {
      this.error.set('Обращение изменилось. Выберите его снова.');
      return;
    }
    this.error.set('');
    this.saving.set(true);
    try {
      await this.reviews.send(
        {
          id: t.id,
          status: action,
          ...(resolution ? { resolution } : {}),
          text: this.response.trim(),
          version: t.version,
          expectedAudio: before.audio,
          requestId: (this.op ||= crypto.randomUUID()),
        },
        this.files()?.files(),
      );
      this.op = crypto.randomUUID();
      if (t.kind === 'audio') await this.study.sync();
      this.comparison = this.selected() ? this.compare(this.selected()!) : undefined;
      this.response = '';
      const status = action === 'confirm' ? proposedResolution(t.history) : action;
      if (this.section() !== 'all') this.section.set(reviewSection(status));
      if (this.filter() && this.filter() !== status) this.filter.set('');
      this.mark(t.id, false);
      if (reviewSection(status) === 'closed') {
        this.details()?.nativeElement.scrollIntoView({ block: 'start' });
      }
      this.study.flash(
        action === 'ready'
          ? 'Решение отправлено преподавателю'
          : action === 'revision'
            ? 'Обращение возвращено на доработку'
            : reviewSection(status) === 'closed' && t.kind === 'remark'
              ? 'Обращение закрыто'
              : 'Статус обновлён',
      );
    } catch (e) {
      this.error.set(reviewError(e));
    } finally {
      this.saving.set(false);
    }
  }
}
