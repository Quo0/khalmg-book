import { Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Workspace } from '../../../core/application/workspace';
import { Remark } from '../../review/ui/remark';
import { grammarContext } from '../../review/ui/review-progress';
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
  imports: [RouterLink, Remark],
  templateUrl: './grammar-question.html',
  styleUrl: './grammar-question.scss',
})
export class GrammarQuestion {
  readonly workspace = inject(Workspace);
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
    const question = this.question();
    switch (question.kind) {
      case 'letters':
        return 'Соберите из букв';
      case 'words':
        return 'Расставьте слова по порядку';
      case 'completeWord':
        return question.words.filter((word) => word.some((part) => part.slot >= 0)).length > 1
          ? 'Дополните слова'
          : 'Дополните слово';
      case 'completeSentence':
        return 'Дополните предложение';
    }
  });

  readonly context = computed(() =>
    grammarContext(this.step(), this.instruction(), this.question(), this.attempt()),
  );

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
