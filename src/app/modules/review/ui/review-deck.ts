import { Component, computed, inject, input, OnDestroy, signal } from '@angular/core';
import { CardReviewsService, ReviewCoverage } from '../../../core/application/card-reviews.service';
import { StudyService } from '../../../core/application/study.service';
import { Assignment, WordAudio } from '../../../core/domain/cloud';
import { catalog } from '../../books/domain/book';
import { Player } from '../../materials/application/player';
import { CardAudio } from '../../training/application/card-audio';
import { wordAudioPath } from '../../training/domain/word-audio';
import { CardPhoto } from '../../training/ui/card-photo';
import { Remark } from './remark';
import { reviewProgress } from './review-progress';

@Component({
  selector: 'kb-review-deck',
  imports: [CardPhoto, Remark],
  providers: [ReviewCoverage],
  templateUrl: './review-deck.html',
  styleUrl: './review-deck.scss',
  host: { class: 'stack' },
})
export class ReviewDeck implements OnDestroy {
  readonly assignment = input.required<Assignment>();
  readonly study = inject(StudyService);
  readonly coverage = inject(ReviewCoverage);
  readonly reviews = inject(CardReviewsService);
  private readonly audio = inject(CardAudio);
  readonly player = inject(Player);
  readonly path = wordAudioPath;
  readonly recordings = computed(() => this.audio.recordings(this.assignment().group || 'book'));
  readonly filter = signal('all');
  readonly filters = [
    { id: 'all', label: 'Все' },
    { id: 'fresh', label: 'Не проверено' },
    { id: 'issue', label: 'С замечаниями' },
    { id: 'ok', label: 'Проверено' },
  ];
  readonly progress = computed(() => {
    const ids = new Set(this.assignment().words);
    const checked = this.coverage.checked;
    return reviewProgress(
      catalog.filter((w) => ids.has(w.id)),
      checked.hasValue() ? checked.value() : new Set(),
      this.reviews.items(),
    );
  });
  readonly rows = computed(() =>
    this.progress().rows.filter((row) => this.filter() === 'all' || row.state === this.filter()),
  );
  private playing = '';
  listen(take: WordAudio) {
    this.playing = this.path(take);
    void this.study.run(() =>
      this.player.pronunciation(
        this.playing,
        take.source === 'book' ? 'Запись учебника' : 'Запись преподавателя',
      ),
    );
  }
  ngOnDestroy() {
    if (this.playing && this.player.key() === this.playing) this.player.stop();
  }
}
