import {
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { Assignment } from '../../../core/domain/cloud';
import { Entry } from '../../books/domain/book';
import { Remark } from '../../review/ui/remark';
import { quizContext } from '../../review/ui/review-progress';
import { QuizImages } from '../application/quiz-images';
import { CardPhoto } from './card-photo';
import { cardIllustration } from './illustrations';
import { buildRound, makeQuestion, optionsFor, Question, QuizPlan } from '../domain/quiz';

@Component({
  selector: 'kb-choice-quiz',
  imports: [RouterLink, CardPhoto, Remark],
  providers: [QuizImages],
  templateUrl: './choice-quiz.html',
  styleUrl: './choice-quiz.scss',
})
export class ChoiceQuiz implements OnInit {
  readonly cardIllustration = cardIllustration;
  private study = inject(StudyService);
  private images = inject(QuizImages);
  plan = input.required<QuizPlan>();
  assignment = input<Assignment>();
  preview = input(false);
  readonly review = input(false);
  readonly quizContext = quizContext;
  trialAnswer = output<string>();
  closed = output<void>();
  round = signal<Question[]>([]);
  index = signal(0);
  question = computed<Question | undefined>(() => this.round()[this.index()]);
  selected = signal<Entry | null>(null);
  mistakes = signal<Question[]>([]);
  correct = computed(() => this.index() + Number(!!this.selected()) - this.mistakes().length);

  pictures = resource({
    params: () => {
      const q = this.question();
      if (!q || (q.target.word && q.options.every((w) => !!w.word))) return undefined;
      return q;
    },
    loader: ({ params, abortSignal }) => this.images.prepare([params], abortSignal),
  });

  ngOnInit() {
    this.start();
  }
  start() {
    this.begin(buildRound(this.plan()));
  }
  retry() {
    const missed = this.mistakes().map(
      (q) => makeQuestion(q.target, q.side, optionsFor(this.plan(), q.target)) ?? q,
    );
    this.begin(missed);
  }
  private begin(questions: Question[]) {
    if (!questions.length) {
      this.study.flash('Недостаточно разных вариантов ответа');
      this.closed.emit();
      return;
    }
    this.round.set(questions);
    this.index.set(0);
    this.mistakes.set([]);
    this.selected.set(null);

    if (!this.preview()) window.scrollTo(0, 0);
  }
  choose(option: Entry) {
    const q = this.question();
    if (!q || this.selected()) return;
    this.selected.set(option);
    if (option.id !== q.target.id) this.mistakes.update((items) => [...items, q]);
    else if (this.preview()) this.trialAnswer.emit(q.target.id + ':' + q.side);
    else if (this.assignment())
      void this.study.run(() => this.study.correctChoice(this.assignment()!, q.target.id, q.side));
  }
  next() {
    if (!this.selected()) return;
    this.selected.set(null);
    this.index.update((i) => i + 1);
    if (!this.preview()) window.scrollTo(0, 0);
  }
}
