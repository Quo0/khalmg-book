import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { LotusToolbar } from './lotus-toolbar';
import { colors } from '../../books/domain/colors';
import { answerLotus, hintLotus, nextLotus, startLotus, switchLotus } from '../domain/lotus';
import { LotusGarden } from './lotus-garden';

@Component({
  selector: 'kb-lotus',
  imports: [LotusToolbar, LotusGarden],
  templateUrl: './lotus.html',
  styleUrl: './lotus.scss',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class Lotus {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly nextButton = viewChild<ElementRef<HTMLButtonElement>>('nextButton');
  private readonly result = viewChild<ElementRef<HTMLHeadingElement>>('result');
  readonly total = colors.length;
  readonly round = signal(startLotus(true));
  readonly reverse = signal(false);
  readonly remaining = computed(() => {
    const { review, petals } = this.round();
    return review.filter((word) => !petals.includes(word)).length;
  });

  constructor() {
    afterRenderEffect(() => {
      const focus = this.nextButton() ?? this.result();
      focus?.nativeElement.focus({ preventScroll: true });
    });
  }

  choose(index: number) {
    this.round.update((r) => answerLotus(r, index));
  }
  hint() {
    this.round.update(hintLotus);
  }
  next() {
    this.round.update(nextLotus);
  }
  direction(reverse: boolean) {
    if (!this.round().waiting.length || this.reverse() === reverse) return;
    this.reverse.set(reverse);
    this.round.update(switchLotus);
  }
  restart(reverse = this.reverse()) {
    this.reverse.set(reverse);
    this.round.set(startLotus());
    window.scrollTo(0, 0);
  }
  onKey(event: KeyboardEvent) {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented)
      return;
    const target = event.target;
    if (!(target instanceof Element) || !/^[1-4]$/.test(event.key)) return;
    if (!target.matches('body, main') && !this.host.nativeElement.contains(target)) return;
    if (!this.round().question || this.round().question?.answer) return;
    event.preventDefault();
    this.choose(Number(event.key) - 1);
  }
}
