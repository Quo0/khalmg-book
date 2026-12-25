import { Location } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { quantity } from '../../../core/ui/format';
import { lessons } from '../../books/domain/book';
import {
  antonymPairs,
  fieldSizes,
  partnerLesson,
  startAntonyms,
  type AntonymLimit,
  type AntonymRound,
} from '../domain/antonyms';
import { AntonymMeadow } from './antonym-meadow';
import { AntonymField } from './antonym-field';
import { AntonymReview } from './antonym-review';

@Component({
  selector: 'kb-antonyms',
  imports: [RouterLink, AntonymMeadow, AntonymField, AntonymReview],
  templateUrl: './antonyms.html',
  styleUrl: './antonyms.scss',
})
export class Antonyms {
  readonly location = inject(Location);
  readonly fromTraining = inject(Router).currentNavigation()?.extras.info === 'training';
  readonly lessons = lessons;
  private readonly initial = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('lesson'));
  readonly selected = signal(
    new Set(lessons.some((l) => l.lesson === this.initial) ? [this.initial] : [1, 2]),
  );
  readonly contextual = signal(true);
  readonly sizes = fieldSizes;
  readonly limit = signal<AntonymLimit>(20);
  readonly mixOnRefill = signal(false);
  readonly canRefill = computed(() => {
    const limit = this.limit();
    return limit !== 'all' && this.pairs().length * 2 > limit;
  });
  readonly pairs = computed(() => antonymPairs(this.selected(), this.contextual()));
  readonly partner = computed(() => partnerLesson(this.selected(), this.contextual()));
  readonly round = signal<AntonymRound | undefined>(undefined);
  readonly quantity = quantity;
  readonly count = computed(() => quantity(this.pairs().length, 'пара', 'пары', 'пар'));
  readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  preset(n: number) {
    this.selected.set(new Set(lessons.slice(0, n).map((l) => l.lesson!)));
  }

  toggle(n: number) {
    const next = new Set(this.selected());
    if (next.has(n)) next.delete(n);
    else next.add(n);
    this.selected.set(next);
  }

  start() {
    if (this.pairs().length) {
      this.round.set(startAntonyms(this.pairs(), this.limit(), this.mixOnRefill()));
      this.focusHeading();
    }
  }

  configure() {
    this.round.set(undefined);
    this.focusHeading();
  }

  focusHeading() {
    const heading = this.heading().nativeElement;
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}
