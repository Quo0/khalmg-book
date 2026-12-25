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
  readonly card = input<Entry>();
  readonly lesson = input<number>();
  readonly detail = input('');
  readonly initialCategory = input(categories[0]);
  readonly word = signal<Entry | undefined>(undefined);
  readonly exercise = signal<number | undefined>(undefined);
  context = '';
  private readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  private readonly files = viewChild(ReviewFiles);
  private readonly reviews = inject(CardReviewsService);
  private readonly photos = inject(CardPhotos);
  private readonly player = inject(Player);
  readonly study = inject(StudyService);
  readonly categories = categories;
  audioId = '';
  readonly scene = resource({
    params: () => this.word()?.id,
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
        !!(this.word() || this.exercise()) &&
        !this.sent() &&
        !!(this.text || this.suggestion || this.files()?.files().length),
    );
  }
  openCurrent() {
    const word = this.card();
    const lesson = this.lesson();
    if (word) this.show(word, this.detail(), this.initialCategory());
    else if (lesson) this.showExercise(lesson, this.detail());
  }
  show(word: Entry, context = '', category = categories[0]) {
    this.word.set(word);
    this.exercise.set(undefined);
    this.open(context, category);
  }
  showExercise(lesson: number, context: string) {
    this.word.set(undefined);
    this.exercise.set(lesson);
    this.open(context, 'Ошибка в упражнении');
  }
  private open(context: string, category: string) {
    this.player.stop();
    this.sent.set('');
    this.error.set('');
    this.audioId =
      this.study.classroom().bookAudio?.find((t) => t.word === this.word()?.id)?.id ?? '';
    this.context = context;
    this.category = category;
    this.frame = -1;
    this.text = this.suggestion = '';
    this.allowDirectClose = true;
    this.requestId = crypto.randomUUID();
    this.panel().nativeElement.showModal();
  }
  async submit() {
    const word = this.word();
    const lesson = this.exercise();
    if ((!word && !lesson) || !this.text.trim() || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const card = word
        ? await cardSnapshot(word, this.photos, this.frame)
        : { id: `exercise-${lesson!}` as const };
      const id = await this.reviews.send(
        {
          requestId: this.requestId,
          card,
          context: this.context,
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
