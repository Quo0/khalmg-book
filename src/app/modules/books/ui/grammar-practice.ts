import {
  Component,
  computed,
  inject,
  signal,
  ElementRef,
  viewChild,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { quantity } from '../../../core/ui/format';
import { grammarSteps, parseLine, type GrammarLesson, type GrammarStep } from '../domain/grammar';
import { GrammarQuestion } from './grammar-question';
import { shuffle } from '../../training/domain/quiz';

@Component({
  selector: 'kb-grammar-practice',
  imports: [RouterLink, GrammarQuestion],
  templateUrl: './grammar-practice.html',
  styleUrl: './grammar-practice.scss',
})
export class GrammarPractice {
  readonly lesson: GrammarLesson | undefined = inject(ActivatedRoute).snapshot.data['practice'];
  readonly all = this.lesson ? grammarSteps(this.lesson) : [];
  readonly training = input<{ steps: GrammarStep[]; mixed: boolean }>();
  readonly closed = output();
  readonly plan = linkedSignal(() => this.training()?.steps ?? []);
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
    this.plan.set(this.training()?.mixed ? shuffle(steps) : steps);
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
