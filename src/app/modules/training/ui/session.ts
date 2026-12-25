import { Location } from '@angular/common';
import { Workspace } from '../../../core/application/workspace';
import { Component, inject } from '@angular/core';
import {
  ActivatedRoute,
  ActivatedRouteSnapshot,
  RedirectCommand,
  Router,
  Routes,
} from '@angular/router';
import type { Assignment } from '../../../core/domain/cloud';
import type { Entry } from '../../books/domain/book';
import type { QuizPlan } from '../domain/quiz';
import { ChoiceQuiz } from './choice-quiz';
import { Flashcards, type CardPlan } from './flashcards';
import { Pairs } from './pairs';
import { games } from './games';
import type { GrammarStep } from '../../books/domain/grammar';
import { GrammarPractice } from '../../books/ui/grammar-practice';

export type Round =
  | { kind: 'grammar'; steps: GrammarStep[]; mixed: boolean }
  | { kind: 'pairs'; words: Entry[]; shuffleWords?: boolean }
  | { kind: 'quiz'; plan: QuizPlan; assignment?: Assignment }
  | { kind: 'cards'; plan: CardPlan; assignment?: Assignment };

@Component({
  imports: [Pairs, Flashcards, ChoiceQuiz, GrammarPractice],
  template: `
    @switch (round.kind) {
      @case ('grammar') {
        <kb-grammar-practice [training]="round" (closed)="location.back()" />
      }
      @case ('pairs') {
        <kb-pairs
          [review]="workspace.teacher()"
          [words]="round.words"
          [shuffleWords]="round.shuffleWords ?? true"
          (closed)="location.back()"
        />
      }
      @case ('quiz') {
        <kb-choice-quiz
          [review]="workspace.teacher()"
          [plan]="round.plan"
          [assignment]="round.assignment"
          (closed)="location.back()"
        />
      }
      @case ('cards') {
        <kb-flashcards
          [plan]="round.plan"
          [assignment]="round.assignment"
          (closed)="location.back()"
        />
      }
    }
  `,
})
export class TrainingSession {
  readonly workspace = inject(Workspace);
  readonly location = inject(Location);
  readonly round: Round = inject(ActivatedRoute).snapshot.data['round'];
}

export const sessions: Routes = [
  ...games.map(({ path, loadComponent }) => ({ path, loadComponent })),
  {
    path: 'session',
    component: TrainingSession,
    resolve: {
      // План существует только в текущем переходе. Перезагрузка не повторяет ответы.
      round: (route: ActivatedRouteSnapshot) => {
        const router = inject(Router);
        return (
          router.currentNavigation()?.extras.info ??
          new RedirectCommand(
            router.createUrlTree(['/train'], { queryParams: route.queryParams }),
            { replaceUrl: true },
          )
        );
      },
    },
  },
];
