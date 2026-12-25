import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  editSlot,
  emptyAttempt,
  evaluate,
  insertToken,
  prepareQuestion,
  type GrammarStep,
} from '../domain/grammar';

@Component({
  selector: 'kb-grammar-question',
  imports: [RouterLink],
  templateUrl: './grammar-question.html',
  styleUrl: './grammar-question.scss',
})
export class GrammarQuestion {
  readonly step = input.required<GrammarStep>();
  readonly last = input.required<boolean>();
  readonly done = output<boolean>();
  readonly isEmpty = (slot: number | null) => slot === null;
  readonly item = computed(() => this.step().item);
  readonly question = computed(() => prepareQuestion(this.item()));
  readonly attempt = linkedSignal(() => emptyAttempt(this.question()));
  readonly submitted = linkedSignal({ source: this.item, computation: () => false });
  readonly grade = computed(() => evaluate(this.question(), this.attempt()));
  readonly instruction = computed(() => {
    if (this.item().letters) return 'Соберите из букв';
    if (!this.item().extra) return 'Расставьте слова по порядку';
    return this.question().answers.length === 1 ? 'Заполните пропуск' : 'Заполните пропуски';
  });

  pick(i: number) {
    if (!this.submitted()) this.attempt.update((a) => insertToken(this.question(), a, i));
  }
  edit(i: number) {
    if (!this.submitted()) this.attempt.update((a) => editSlot(a, i));
  }
  reset() {
    if (!this.submitted()) this.attempt.set(emptyAttempt(this.question()));
  }
  check() {
    if (this.grade()) this.submitted.set(true);
  }
}
