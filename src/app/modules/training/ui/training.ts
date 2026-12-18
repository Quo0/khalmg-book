import { Workspace } from '../../../core/application/workspace';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink, RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from '../../../core/application/study.service';
import { Player } from '../../materials/application/player';
import { CardAudio } from '../application/card-audio';
import type { Round } from './session';
import { lessons, sectionAt } from '../../books/domain/book';
import { Direction } from '../domain/study';
import { quizTargets } from '../domain/quiz';
import { WordPicker } from './word-picker';
import { RoundOptions } from './round-options';
import { roundKeys } from '../domain/round';

type Source = 'today' | 'enrolled' | 'lesson' | 'fav' | 'custom';
type Format = Direction | 'quiz' | 'audio' | 'pairs';
const forms = new Intl.PluralRules('ru');
function quantity(n: number, one: string, few: string, many: string) {
  const form = forms.select(n);
  return n + ' ' + (form === 'one' ? one : form === 'few' ? few : many);
}

@Component({
  imports: [FormsModule, RouterLink, RouterOutlet, WordPicker, RoundOptions],
  templateUrl: './training.html',
  styleUrl: './training.scss',
})
export class Training {
  readonly workspace = inject(Workspace);
  study = inject(StudyService);
  private player = inject(Player);
  private audio = inject(CardAudio);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = this.route.snapshot.queryParams;
  private readonly preview = this.workspace.enteringMode() === 'teacher';
  assignment = this.study
    .myWork()
    .find(
      (a) => a.id === this.params['assignment'] && a.group === (this.params['group'] ?? 'local'),
    );
  lessons = lessons;
  private initialLesson = lessons.find((s) => s.lesson === Number(this.params['lesson']))?.lesson;
  lesson = signal(
    this.assignment?.lesson ??
      this.initialLesson ??
      (this.preview ? 1 : (sectionAt(this.study.page())?.lesson ?? 1)),
  );
  source = signal<Source>(
    this.preview || this.initialLesson
      ? 'lesson'
      : this.params['lesson'] === 'fav'
        ? 'fav'
        : this.params['lesson'] === 'custom'
          ? 'custom'
          : 'today',
  );
  selected = signal<string[]>([]);
  onlyToday = signal(!!this.assignment);
  format = signal<Format>(
    this.preview
      ? 'k'
      : this.params['mode'] === 'quiz'
        ? 'quiz'
        : (this.assignment?.direction ?? 'both'),
  );
  quizDirection = signal<Direction>(this.assignment?.direction ?? 'k');
  size = signal<number | null>(null);
  previous = signal(true);
  formats = [
    { id: 'k', icon: 'arrow-right', name: 'Слово → перевод', hint: 'С калмыцкого на русский' },
    { id: 'r', icon: 'arrow-left', name: 'Перевод → слово', hint: 'С русского на калмыцкий' },
    {
      id: 'both',
      icon: 'arrow-right-arrow-left',
      name: 'В обе стороны',
      hint: 'Карточки в двух направлениях',
    },
    { id: 'quiz', icon: 'list-check', name: 'Выбор ответа', hint: 'Один из четырёх вариантов' },
    { id: 'pairs', icon: 'th-large', name: 'Пары', hint: 'Соедините слова с переводами' },
    {
      id: 'audio',
      icon: 'headphones',
      name: 'Аудирование',
      hint: 'Перевод на слух, только слова с записью',
    },
  ] as const;
  quiz = computed(() => this.format() === 'quiz');
  quizHint = computed(
    () =>
      ({
        k: 'С калмыцкого на русский',
        r: 'С русского на калмыцкий',
        both: this.assignment ? 'В обе стороны' : 'Чередовать направления',
      })[this.quizDirection()],
  );
  readonly active = signal(false);
  constructor() {
    void this.player.refresh().catch(() => this.study.flash('Записи на устройстве недоступны'));
  }
  wordCount(n: number) {
    return quantity(n, 'слово', 'слова', 'слов');
  }
  private ids = computed(() => {
    const words = this.study.words();
    const favorites = new Set(this.study.favorites());
    const enrolled = this.study.enrolled();
    return {
      today: enrolled,
      enrolled,
      lesson: this.selected().length
        ? this.selected()
        : words.filter((w) => w.lesson === this.lesson()).map((w) => w.id),
      fav: words.filter((w) => favorites.has(w.id)).map((w) => w.id),
      custom: this.study.custom().map((w) => w.id),
    };
  });
  sources = computed(
    () =>
      [
        {
          id: 'today',
          name: 'На сегодня',
          icon: 'calendar',
          hint: 'Ваши повторения и до ' + this.study.limit() + ' новых слов в день',
        },
        {
          id: 'enrolled',
          name: 'Все изучаемые слова',
          icon: 'clone',
          hint: 'Ваши уроки, задания и личные слова',
        },
        {
          id: 'lesson',
          name: 'Из уроков',
          icon: 'book',
          hint: this.selected().length
            ? 'Своя подборка · ' + this.wordCount(this.selected().length)
            : this.source() === 'lesson'
              ? 'Урок ' + this.lesson() + (this.onlyToday() ? ' · на сегодня' : ' · все слова')
              : 'Целый урок или отдельные слова',
        },
        { id: 'fav', name: 'Избранное', icon: 'star', hint: this.wordCount(this.ids().fav.length) },
        {
          id: 'custom',
          name: 'Мои слова',
          icon: 'pencil',
          hint: this.wordCount(this.ids().custom.length),
        },
      ] as const,
  );
  scope = computed(() => this.assignment?.words ?? this.ids()[this.source()]);
  canFilter = computed(() =>
    this.assignment
      ? !this.quiz() && this.format() !== 'pairs'
      : !['today', 'enrolled'].includes(this.source()),
  );
  scheduled = computed(
    () =>
      this.workspace.student() &&
      (this.canFilter() ? this.onlyToday() : !this.assignment && this.source() === 'today'),
  );
  sourceName = computed(
    () =>
      this.assignment?.title ??
      (this.source() === 'lesson' && !this.selected().length
        ? 'Урок ' + this.lesson()
        : this.sources().find((s) => s.id === this.source())!.name),
  );
  direction = computed<Direction>(() => {
    const f = this.format();
    return f === 'pairs' ? 'both' : f === 'audio' ? 'k' : f === 'quiz' ? this.quizDirection() : f;
  });
  audioIds = computed(() => {
    const recordings = this.audio.recordings(this.assignment?.group);
    const personal = this.audio.personal(this.assignment?.group);
    return this.scope().filter(
      (id) => recordings.has(id) || personal.has(this.audio.personalKey(id)),
    );
  });
  noAudio = computed(() => this.format() === 'audio' && !this.audioIds().length);
  keys = computed(() =>
    this.study.plan(
      this.format() === 'audio' ? this.audioIds() : this.scope(),
      this.direction(),
      !this.scheduled(),
    ),
  );
  targets = computed(() => quizTargets(this.study.words(), this.keys()));
  total = computed(() => this.targets().length);
  count = computed(() => Math.min(this.total(), this.size() ?? (this.quiz() ? 10 : Infinity)));
  cardKeys = computed(() =>
    roundKeys(this.keys(), this.targets(), this.count(), !this.scheduled()),
  );
  roundInfo = computed(() => {
    if (!this.total()) return this.empty();
    const hint =
      this.format() === 'pairs' && this.count() > 5
        ? 'Когда останутся две пары, добавим новые. '
        : this.format() === 'audio'
          ? 'Подойдут только слова с записью. '
          : this.format() === 'both'
            ? 'У одного слова может быть две карточки. '
            : '';
    const order = this.scheduled()
      ? 'Объём занятия не меняет дневной лимит.'
      : this.count() < this.total()
        ? 'Слова выбираются случайно.'
        : 'Вся подборка за одно занятие.';
    return hint + this.countText() + ' за занятие. ' + order;
  });
  questionCount = computed(() => this.count() * (this.assignment?.direction === 'both' ? 2 : 1));
  countText = computed(() =>
    this.format() === 'pairs'
      ? quantity(this.count(), 'пара', 'пары', 'пар')
      : this.quiz()
        ? quantity(this.questionCount(), 'вопрос', 'вопроса', 'вопросов')
        : quantity(this.cardKeys().length, 'карточка', 'карточки', 'карточек'),
  );
  previousLesson = computed(() => {
    const set = new Set(this.targets().map((t) => t.word.lesson));
    const lesson = this.targets()[0]?.word.lesson;
    return set.size === 1 && lesson > 1 ? lesson - 1 : 0;
  });
  scans = computed(() => this.targets().some((t) => !t.word.word));
  empty = computed(() => {
    if (!this.scope().length)
      return this.source() === 'fav'
        ? 'Отметьте слова звёздочкой в словаре.'
        : 'Добавьте свои слова в словаре.';
    if (this.noAudio()) {
      if (this.study.user()?.local)
        return 'Здесь ещё нет записей. Прикрепите аудио после показа ответа на карточке.';
      if (!this.study.online()) return 'Нет сохранённых записей. Подключитесь к интернету.';
      return this.audio.teaching().length && !this.assignment
        ? 'Здесь ещё нет записей. Добавьте произношение после показа ответа на карточке учебника.'
        : 'Здесь ещё нет записей. Когда учитель добавит произношение, слова появятся в аудировании.';
    }
    return 'Сейчас в этом направлении нечего повторять. Дневной лимит новых слов можно изменить в настройках.';
  });
  selectSource(id: Source) {
    if (this.source() !== id) this.onlyToday.set(false);
    this.source.set(id);
  }
  private round(): Round {
    if (this.format() === 'pairs') {
      return {
        kind: 'pairs',
        words: quizTargets(this.study.words(), this.cardKeys()).map((t) => t.word),
      };
    }
    const assignment = this.assignment;
    if (this.quiz()) {
      return {
        kind: 'quiz',
        assignment,
        plan: {
          entries: this.study.words(),
          targets: this.scheduled() ? this.targets().slice(0, this.count()) : this.targets(),
          limit: this.count(),
          previous: !!this.previousLesson() && this.previous(),
          double: assignment?.direction === 'both',
        },
      };
    }
    return {
      kind: 'cards',
      assignment,
      plan: {
        keys: this.cardKeys(),
        title: this.sourceName(),
        free: !this.scheduled(),
        listening: this.format() === 'audio',
      },
    };
  }
  start() {
    if (!this.count() || this.router.currentNavigation()) return;
    void this.router.navigate(['session'], {
      relativeTo: this.route,
      queryParamsHandling: 'preserve',
      info: this.round(),
    });
  }
  finish() {
    this.active.set(false);
    this.study.now.set(Date.now());
  }
}
