import { ReviewMedia } from './review-media';
import { Component, ElementRef, inject, input, signal, viewChild, resource } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CardReviewsService, reviewError } from '../../../core/application/card-reviews.service';
import { StudyService } from '../../../core/application/study.service';
import { watchDraft } from '../../../core/application/workspace';
import { categories } from '../../../core/domain/card-reviews';
import { Entry } from '../../books/domain/book';
import { CardPhotos } from '../../training/application/card-photos';
import { Player } from '../../materials/application/player';
import { ReviewFiles } from './review-files';
import { cardSnapshot } from './snapshot';

@Component({
  selector: 'kb-remark',
  imports: [FormsModule, RouterLink, ReviewFiles, ReviewMedia],
  templateUrl: './remark.html',
  styleUrl: './remark.scss',
})
export class Remark {
  readonly word = input.required<Entry>();
  private readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  private readonly files = viewChild(ReviewFiles);
  private readonly reviews = inject(CardReviewsService);
  private readonly photos = inject(CardPhotos);
  private readonly player = inject(Player);
  readonly study = inject(StudyService);
  readonly categories = categories;
  audioId = '';
  readonly opened = signal(false);
  readonly scene = resource({
    params: () => (this.opened() ? this.word().id : undefined),
    loader: ({ params }) => this.photos.load(params),
  });
  readonly error = signal('');
  readonly sent = signal('');
  readonly saving = signal(false);
  private requestId = '';
  category = categories[0];
  frame = -1;
  text = '';
  suggestion = '';
  allowDirectClose = true;
  constructor() {
    watchDraft(
      () =>
        this.opened() &&
        !this.sent() &&
        !!(this.text || this.suggestion || this.files()?.files().length),
    );
  }
  show() {
    this.player.stop();
    this.sent.set('');
    this.error.set('');
    this.audioId =
      this.study.classroom().bookAudio?.find((t) => t.word === this.word().id)?.id ?? '';
    this.category = categories[0];
    this.frame = -1;
    this.text = this.suggestion = '';
    this.allowDirectClose = true;
    this.requestId = crypto.randomUUID();
    this.opened.set(true);
    this.panel().nativeElement.showModal();
  }
  async submit() {
    if (!this.text.trim() || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const card = await cardSnapshot(this.word(), this.photos, this.frame);
      const id = await this.reviews.send(
        {
          requestId: this.requestId,
          card,
          text: this.text,
          suggestion: this.suggestion,
          category: this.category,
          audioId: this.audioId,
          allowDirectClose: this.allowDirectClose,
        },
        this.files()?.files(),
      );
      this.sent.set(id);
    } catch (e) {
      this.error.set(reviewError(e));
    } finally {
      this.saving.set(false);
    }
  }
}
