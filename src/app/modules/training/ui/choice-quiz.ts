import {
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  resource,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { Assignment } from '../../../core/domain/cloud';
import { catalog, lessons, sectionAt, Entry } from '../../books/domain/book';
import { QuizImages } from '../application/quiz-images';
import { buildRound, makeQuestion, Question, quizPool } from '../domain/quiz';
import { Direction } from '../domain/study';

@Component({
  selector: 'kb-choice-quiz',
  imports: [FormsModule, RouterLink],
  providers: [QuizImages],
  templateUrl: './choice-quiz.html',
  styleUrl: './choice-quiz.scss',
})
export class ChoiceQuiz {
  private study = inject(StudyService);
  private images = inject(QuizImages);
  initialLesson = input.required<string>();
  assignment = input<Assignment>();
  active = model(false);
  lessons = lessons;
  lesson = linkedSignal(
    () =>
      this.assignment()?.lesson ??
      lessons.find((s) => s.lesson === Number(this.initialLesson()))?.lesson ??
      sectionAt(this.study.page())?.lesson ??
      1,
  );
  direction = linkedSignal<Direction>(() => this.assignment()?.direction ?? 'k');
  previous = signal(true);
  readonly all = Infinity;
  size = signal(10);
  pool = computed(() => quizPool(catalog, this.lesson(), this.previous()));
  total = computed(
    () =>
      this.pool().filter(
        (w) =>
          w.lesson === this.lesson() &&
          (!this.assignment() || this.assignment()!.words.includes(w.id)),
      ).length,
  );
  count = computed(() => Math.min(this.size(), this.total()));
  questionLabel = computed(() => {
    const n = this.count();
    if (n % 100 >= 11 && n % 100 <= 14) return 'вопросов';
    if (n % 10 === 1) return 'вопрос';
    return n % 10 >= 2 && n % 10 <= 4 ? 'вопроса' : 'вопросов';
  });
  scans = computed(() => this.pool().some((w) => !w.word));
  round = signal<Question[]>([]);
  index = signal(0);
  question = computed<Question | undefined>(() => this.round()[this.index()]);
  selected = signal<Entry | null>(null);
  mistakes = signal<Question[]>([]);
  correct = computed(() => this.index() + Number(!!this.selected()) - this.mistakes().length);
  pictures = resource({
    params: () => (this.round().length && this.scans() ? this.round() : undefined),
    loader: ({ params, abortSignal }) => this.images.prepare(params, abortSignal),
  });

  start() {
    this.begin(
      buildRound(
        this.pool(),
        this.lesson(),
        this.direction(),
        this.count(),
        this.assignment()?.words,
      ),
    );
  }
  retry() {
    const missed = this.mistakes().map((q) => makeQuestion(q.target, q.side, this.pool()) ?? q);
    this.begin(missed);
  }
  private begin(questions: Question[]) {
    if (!questions.length) {
      this.study.flash('Недостаточно разных вариантов ответа');
      return;
    }
    this.round.set(questions);
    this.index.set(0);
    this.mistakes.set([]);
    this.selected.set(null);
    this.active.set(true);
    window.scrollTo(0, 0);
  }
  choose(option: Entry) {
    const q = this.question();
    if (!q || this.selected()) return;
    this.selected.set(option);
    if (option.id !== q.target.id) this.mistakes.update((items) => [...items, q]);
  }
  next() {
    if (!this.selected()) return;
    this.selected.set(null);
    this.index.update((i) => i + 1);
    window.scrollTo(0, 0);
  }
  close() {
    this.active.set(false);
    this.round.set([]);
    this.selected.set(null);
    this.mistakes.set([]);
  }
}
