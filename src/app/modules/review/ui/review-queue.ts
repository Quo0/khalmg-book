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
import { CardReview, ReviewStatus, statuses } from '../../../core/domain/card-reviews';
import { FileStorage } from '../../../core/domain/cloud';
import { StudyService } from '../../../core/application/study.service';
import { CardPhotos } from '../../training/application/card-photos';
import { CardPhoto } from '../../training/ui/card-photo';
import { catalog } from '../../books/domain/book';
import { ReviewFiles } from './review-files';
import { cardSnapshot } from './snapshot';

@Component({
  selector: 'kb-review-media',
  template: ` @if (blob.hasValue()) {
      @if (image()) {
        <img class="attachment" [src]="blob.value()" [alt]="name()" />
      } @else {
        <audio [src]="blob.value()" [attr.aria-label]="name()" controls></audio>
      }
      <a [href]="blob.value()" [download]="name()" class="link"
        ><i class="pi pi-download"></i> {{ name() }}</a
      >
    } @else if (blob.error()) {
      <button class="link" (click)="blob.reload()">Загрузить файл снова</button>
    } @else {
      <small>Загружаем файл…</small>
    }`,
  styles: [
    `
      :host {
        display: grid;
        gap: 4px;
        min-width: 0;
      }
      img {
        max-width: 100%;
        max-height: 320px;
        border-radius: 12px;
      }
      audio {
        width: 100%;
      }
      a {
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class ReviewMedia {
  readonly path = input.required<string>();
  readonly image = input(false);
  readonly name = input.required<string>();
  private readonly files = inject(FileStorage);
  readonly blob = resource({
    params: () => this.path(),
    loader: async ({ params, abortSignal }) => {
      const blob = await this.files.get(params);
      abortSignal.throwIfAborted();
      return URL.createObjectURL(blob);
    },
  });
  constructor() {
    effect((cleanup) => {
      if (this.blob.hasValue()) {
        const url = this.blob.value();
        cleanup(() => URL.revokeObjectURL(url));
      }
    });
  }
}
@Component({
  selector: 'kb-review-queue',
  imports: [FormsModule, DatePipe, RouterLink, CardPhoto, ReviewFiles, ReviewMedia],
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
  readonly lesson = signal(0);
  readonly lessons = computed(() =>
    [...new Set(this.reviews.items().map((t) => t.card.lesson))].sort((a, b) => a - b),
  );
  readonly visible = computed(() => {
    const query = this.search().trim().toLowerCase().replace(/^№\s*/, '');
    return this.reviews
      .items()
      .filter(
        (t) =>
          (!this.lesson() || t.card.lesson === this.lesson()) &&
          (!this.filter() || this.filter() === t.status) &&
          (t.id + ' ' + t.card.word + ' ' + t.card.translation + ' ' + t.name)
            .toLowerCase()
            .includes(query),
      )
      .sort((a, b) => this.priority(a) - this.priority(b));
  });
  private priority(t: CardReview) {
    return ['fixed', 'declined'].includes(t.status)
      ? 2
      : (this.admin() ? t.status === 'new' : t.unread)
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
  private version = 0;
  private op = '';
  constructor() {
    effect(() => {
      const t = this.selected();
      if (t && !this.version) this.version = t.version;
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
    this.selection.set(t?.id ?? '');
    this.response = '';
    this.error.set('');
    this.version = t?.version ?? 0;
    this.op = crypto.randomUUID();
  }
  async change(t: CardReview, status: ReviewStatus) {
    if (this.saving()) return;
    if (this.version && this.version !== t.version) {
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
          requestId: (this.op ||= crypto.randomUUID()),
        },
        this.files()?.files(),
      );
      this.op = crypto.randomUUID();
      this.version = t.version + 1;
      this.response = '';
      this.study.flash('Статус обновлён');
    } catch (e) {
      this.error.set(reviewError(e));
    } finally {
      this.saving.set(false);
    }
  }
}
