import {
  Component,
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
import {
  CardReview,
  ReviewStatus,
  statuses,
  ReviewComparison,
} from '../../../core/domain/card-reviews';
import { ReviewMedia } from './review-media';
import { StudyService } from '../../../core/application/study.service';
import { CardPhotos } from '../../training/application/card-photos';
import { CardPhoto } from '../../training/ui/card-photo';
import { catalog } from '../../books/domain/book';
import { ReviewTransfer } from './review-transfer';
import { ReviewFiles } from './review-files';
import { cardSnapshot } from './snapshot';

@Component({
  selector: 'kb-review-queue',
  imports: [FormsModule, DatePipe, RouterLink, CardPhoto, ReviewFiles, ReviewMedia, ReviewTransfer],
  templateUrl: './review-queue.html',
  styleUrl: './review-queue.scss',
})
export class ReviewQueue {
  readonly admin = input(false);
  readonly reviews = inject(CardReviewsService);
  readonly study = inject(StudyService);
  readonly labels = statuses;
  readonly codes = Object.keys(statuses) as ReviewStatus[];
  readonly search = signal('');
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
    this.reviews.items().filter((t) => this.marked().includes(t.id)),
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
          (!this.kind() || t.kind === this.kind()) &&
          (!this.lesson() || t.card.lesson === this.lesson()) &&
          (!this.filter() || this.filter() === t.status) &&
          (t.id + ' ' + t.card.word + ' ' + t.card.translation + ' ' + t.name)
            .toLowerCase()
            .includes(query),
      )
      .sort((a, b) => this.priority(a) - this.priority(b));
  });
  private priority(t: CardReview) {
    return ['fixed', 'declined', 'withdrawn', 'replaced', 'published'].includes(t.status)
      ? 2
      : (this.admin() ? ['new', 'pending'].includes(t.status) : t.unread)
        ? 0
        : 1;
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
  readonly saving = signal(false);
  readonly error = signal('');
  readonly files = viewChild(ReviewFiles);
  response = '';
  private comparison?: ReviewComparison;
  private compare(t: CardReview) {
    return new ReviewComparison(t.version, t.kind === 'audio' ? (this.live()?.id ?? '') : '');
  }
  readonly missingAudio = computed(() =>
    this.reviews.items().some((t) => t.id === this.selected()?.audioId && t.removedAt),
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
    effect(() => {
      const t = this.selected();
      if (t && !this.comparison) this.comparison = this.compare(t);
      if (!t || this.admin()) return;
      if (t.unread)
        void this.reviews
          .read(t)
          .catch(() => this.error.set('Не удалось отметить обращение прочитанным.'));
    });
  }
  select(t?: CardReview) {
    if (this.saving()) return;
    if ((this.response || this.files()?.files().length) && !confirm('Отменить ввод ответа?'))
      return;
    this.files()?.reset();
    this.selection.set(t?.id ?? '');
    this.response = '';
    this.error.set('');
    this.comparison = t ? this.compare(t) : undefined;
    this.op = crypto.randomUUID();
  }
  async change(t: CardReview, status: ReviewStatus) {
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
          status,
          text: this.response,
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
      this.study.flash('Статус обновлён');
    } catch (e) {
      this.error.set(reviewError(e));
    } finally {
      this.saving.set(false);
    }
  }
}
