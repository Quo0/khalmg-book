import {
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  OnDestroy,
  output,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Entry } from '../../books/domain/book';
import { Remark } from '../../review/ui/remark';
import { pairsContext } from '../../review/ui/review-progress';
import { QuizImages } from '../application/quiz-images';
import { removePair, startPairs } from '../domain/pairs';
import type { Side } from '../domain/quiz';

interface Pick {
  side: Side;
  id: string;
}
@Component({
  selector: 'kb-pairs',
  imports: [RouterLink, Remark],
  providers: [QuizImages],
  templateUrl: './pairs.html',
  styleUrl: './pairs.scss',
})
export class Pairs implements OnDestroy {
  words = input.required<Entry[]>();
  readonly review = input(false);
  shuffleWords = input(true);
  closed = output<void>();
  sides = ['k', 'r'] as const;
  board = linkedSignal(() => startPairs(this.words(), this.shuffleWords()));
  active = computed(() => this.board().k.filter((w) => !!w));
  done = computed(() => this.words().length - this.board().waiting.length - this.active().length);
  first = signal<Pick | null>(null);
  readonly reviewWord = computed(() => this.active().find((w) => w.id === this.first()?.id));
  readonly reviewLesson = computed(() => {
    const words = this.active();
    const lesson = words[0]?.lesson;
    return words.every((word) => word.lesson === lesson) ? lesson : undefined;
  });
  readonly context = computed(() => pairsContext(this.active()));
  second = signal<Pick | null>(null);
  hit = computed(() => !!this.second() && this.first()?.id === this.second()?.id);
  mistakes = signal(0);
  private timer?: ReturnType<typeof setTimeout>;
  private images = inject(QuizImages);
  private scans = computed(() => this.active().filter((w) => !w.word));
  // Retain the two surviving scan pairs while rendering only the new tiles.
  private previous: Record<string, string> = {};
  pictures = resource({
    params: () => (this.scans().length ? this.scans() : undefined),
    loader: async ({ params, abortSignal }) => {
      const loaded = await this.images.pairs(
        params.filter((w) => !this.previous[w.id + ':k']),
        abortSignal,
      );
      abortSignal.throwIfAborted();
      const next: Record<string, string> = {};
      for (const w of params)
        for (const side of this.sides) {
          const key = w.id + ':' + side;
          next[key] = loaded[key] ?? this.previous[key];
        }
      this.previous = next;
      return next;
    },
  });
  picture(w: Entry, side: Side) {
    const key = w.id + ':' + side;
    return this.pictures.hasValue() ? this.pictures.value()[key] : this.previous[key];
  }
  selected(side: Side, id: string) {
    return [this.first(), this.second()].some((p) => p?.side === side && p.id === id);
  }
  pick(side: Side, id: string) {
    if (this.second()) return;
    const first = this.first();
    if (!first || first.side === side) {
      this.first.set(first?.id === id ? null : { side, id });
      return;
    }
    this.second.set({ side, id });
    const correct = first.id === id;
    if (!correct) this.mistakes.update((n) => n + 1);
    this.timer = setTimeout(
      () => {
        if (correct) this.board.update((b) => removePair(b, id));
        this.first.set(null);
        this.second.set(null);
      },
      correct ? 300 : 550,
    );
  }
  restart() {
    this.board.set(startPairs(this.words(), this.shuffleWords()));
    this.mistakes.set(0);
  }
  ngOnDestroy() {
    clearTimeout(this.timer);
  }
}
