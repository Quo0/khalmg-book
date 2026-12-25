import { Component, computed, inject, signal, ElementRef, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { quantity } from '../../../core/ui/format';
import { grammarSteps, parseLine, type GrammarLesson, type GrammarStep } from '../domain/grammar';
import { GrammarQuestion } from './grammar-question';

@Component({
  selector: 'kb-grammar-practice',
  imports: [RouterLink, GrammarQuestion],
  templateUrl: './grammar-practice.html',
  styleUrl: './grammar-practice.scss',
})
export class GrammarPractice {
  readonly lesson: GrammarLesson = inject(ActivatedRoute).snapshot.data['practice'];
  readonly all = grammarSteps(this.lesson.units);
  readonly plan = signal<GrammarStep[]>([]);
  readonly index = signal(0);
  readonly missed = signal<GrammarStep[]>([]);
  readonly current = computed(() => this.plan().at(this.index()));
  readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  readonly grammarSteps = grammarSteps;
  readonly parseLine = parseLine;

  count(n: number) {
    return quantity(n, 'задание', 'задания', 'заданий');
  }

  start(steps: GrammarStep[]) {
    this.plan.set(steps);
    this.index.set(0);
    this.missed.set([]);
    this.backToTop();
  }

  next(correct: boolean) {
    if (!correct) this.missed.update((items) => [...items, this.current()!]);
    this.index.update((i) => i + 1);
    this.backToTop();
  }

  private backToTop() {
    this.heading().nativeElement.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}
