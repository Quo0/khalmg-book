import { lessonLabel } from '../../../core/domain/assignments';
import { Workspace } from '../../../core/application/workspace';
import { Component, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from '../../../core/application/study.service';
import { assignmentCount, quantity } from '../../../core/ui/format';
import { Player } from '../../materials/application/player';
import { CardAudio } from '../application/card-audio';
import type { Round } from './session';
import { lessons, sectionAt } from '../../books/domain/book';
import { colors } from '../../books/domain/colors';
import { assignmentQueue, Direction } from '../domain/study';
import { quizTargets, shuffle } from '../domain/quiz';
import { LessonPicker } from './lesson-picker';
import { GrammarSetup } from '../application/grammar-setup';
import { assignedGrammarLessons } from '../domain/grammar-round';
import { GrammarTopics } from './grammar-topics';
import { TrainingTabs } from './training-tabs';
import { MiniGames } from './mini-games';
import { WordPicker } from './word-picker';
import { RoundOptions } from './round-options';
import { roundKeys, showListeningFormat, shuffledKeys } from '../domain/round';

type Source = 'today' | 'enrolled' | 'lesson' | 'fav' | 'custom' | 'colors';
type Format = Direction | 'quiz' | 'audio' | 'pairs';

@Component({
  imports: [
    FormsModule,
    RouterLink,
    RouterOutlet,
    LessonPicker,
    WordPicker,
    RoundOptions,
    MiniGames,
    GrammarTopics,
    TrainingTabs,
  ],
  templateUrl: './training.html',
  styleUrl: './training.scss',
})
export class Training {
  readonly lessonLabel = lessonLabel;
  readonly workspace = inject(Workspace);
  study = inject(StudyService);
  private player = inject(Player);
  private audio = inject(CardAudio);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  private readonly preview = this.workspace.enteringMode() === 'teacher';
  readonly requested = computed(() => this.params().get('assignment'));
  readonly assignment = computed(() =>
    this.study
      .myWork()
      .find(
        (a) => a.id === this.requested() && a.group === (this.params().get('group') ?? 'local'),
      ),
  );
  private readonly assignedDirection = computed(() => this.assignment()?.direction);
  readonly assignmentGroup = computed(
    () => this.workspace.groups().find((group) => group.id === this.assignment()?.group)?.title,
  );
  readonly lessonPicker = viewChild(LessonPicker);
  private readonly lessonParam = computed(() => this.params().get('lesson'));
  private readonly initialLesson = computed(
    () => lessons.find((s) => s.lesson === Number(this.lessonParam()))?.lesson,
  );
  readonly lessonIds = linkedSignal(() => [
    this.initialLesson() ?? (this.preview ? 1 : (sectionAt(this.study.page())?.lesson ?? 1)),
  ]);
  readonly shuffleWords = linkedSignal(() => !this.preview && !this.initialLesson());
  readonly lessonName = computed(() => {
    const ids = this.grammar() ? this.grammarSetup.selected() : this.lessonIds();
    if (!ids.length) return 'Выберите уроки';
    if (ids.length === 1) return 'Урок ' + ids[0];
    if (ids.length === lessons.length) return 'Все уроки';
    return ids.length <= 4
      ? 'Уроки ' + ids.join(', ')
      : quantity(ids.length, 'урок', 'урока', 'уроков');
  });
  source = linkedSignal<Source>(() => {
    if (this.preview || this.initialLesson()) return 'lesson';
    const source = this.lessonParam();
    return source === 'fav' || source === 'custom' || source === 'colors' ? source : 'today';
  });
  selected = signal<string[]>([]);
  readonly noLessons = computed(
    () =>
      !this.grammar() &&
      !this.assignment() &&
      this.source() === 'lesson' &&
      !this.selected().length &&
      !this.lessonIds().length,
  );
  onlyToday = signal(false);
  practice = signal(false);
  readonly hasTabs = computed(
    () => !this.requested() && (this.workspace.student() || this.workspace.teacher()),
  );
  readonly grammar = computed(() => this.hasTabs() && this.params().get('mode') === 'grammar');
  readonly format = linkedSignal<string | null, Format>({
    source: this.requested,
    computation: (assignment, previous) => {
      if (this.params().get('mode') === 'quiz') return 'quiz';
      if (assignment) return this.assignedDirection() ?? 'both';
      // Смена вкладки сохраняет последний свободный формат слов.
      return previous?.source === null ? previous.value : this.preview ? 'k' : 'both';
    },
  });
  chooseTab(grammar: boolean) {
    if (grammar === this.grammar()) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      queryParams: { mode: grammar ? 'grammar' : null },
      replaceUrl: true,
    });
  }
  readonly grammarSetup = new GrammarSetup(
    this.grammar,
    computed(() =>
      this.source() === 'lesson' && (this.preview || !this.selected().length)
        ? new Set(this.lessonIds())
        : assignedGrammarLessons(this.workspace.studentPlans()),
    ),
  );
  readonly assignmentCount = assignmentCount;
  readonly kinds = [
    {
      id: 'all',
      icon: 'objects-column',
      name: 'Все виды заданий',
      hint: 'Сборка и дополнение слов и фраз',
    },
    { id: 'words', icon: 'sort-alt', name: 'Собрать фразу', hint: 'Расставьте слова по порядку' },
    {
      id: 'letters',
      icon: 'pencil',
      name: 'Собрать из букв',
      hint: 'Восстановите слово или фразу',
    },
    {
      id: 'completeWord',
      icon: 'align-left',
      name: 'Дополнить слово',
      hint: 'Подберите окончание, суффикс или частицу',
    },
    {
      id: 'completeSentence',
      icon: 'list-check',
      name: 'Дополнить предложение',
      hint: 'Вставьте недостающие слова и выражения',
    },
  ] as const;
  quizDirection = linkedSignal<Direction>(() => this.assignedDirection() ?? 'k');
  size = signal<number | null>(null);
  previous = signal(true);
  private readonly allFormats = [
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
  readonly formats = this.allFormats.filter(({ id }) => showListeningFormat || id !== 'audio');
  quiz = computed(() => !this.grammar() && this.format() === 'quiz');
  quizHint = computed(
    () =>
      ({
        k: 'С калмыцкого на русский',
        r: 'С русского на калмыцкий',
        both: this.assignment() ? 'В обе стороны' : 'Чередовать направления',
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
    const words = this.study.trainingWords();
    const favorites = new Set(this.study.favorites());
    const enrolled = this.study.enrolled();
    const lessonIds = new Set(this.lessonIds());
    return {
      today: enrolled,
      enrolled,
      lesson: this.selected().length
        ? this.selected()
        : words.filter((w) => lessonIds.has(w.lesson)).map((w) => w.id),
      fav: words.filter((w) => favorites.has(w.id)).map((w) => w.id),
      custom: this.study.custom().map((w) => w.id),
      colors: colors.map((w) => w.id),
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
              ? this.lessonName() + (this.onlyToday() ? ' · на сегодня' : '')
              : 'Один или несколько уроков, отдельные слова',
        },
        { id: 'fav', name: 'Избранное', icon: 'star', hint: this.wordCount(this.ids().fav.length) },
        {
          id: 'colors',
          name: 'Цвета',
          icon: 'palette',
          hint: this.wordCount(colors.length) + ' · с образцами цветов',
        },
        {
          id: 'custom',
          name: 'Мои слова',
          icon: 'pencil',
          hint: this.wordCount(this.ids().custom.length),
        },
      ] as const,
  );
  readonly remaining = computed(() => {
    const a = this.assignment();
    return a ? assignmentQueue(this.study.state(), a) : [];
  });
  scope = computed(() => {
    const a = this.assignment();
    if (!a) return this.ids()[this.source()];
    if (!this.remaining().length || this.format() === 'pairs' || (!this.quiz() && this.practice()))
      return a.words;
    return [...new Set(this.remaining().map((key) => key.slice(0, -2)))];
  });
  canFilter = computed(() =>
    this.assignment()
      ? !!this.remaining().length && !this.quiz() && this.format() !== 'pairs'
      : !['today', 'enrolled'].includes(this.source()),
  );
  graded = computed(
    () =>
      this.workspace.student() &&
      (this.assignment()
        ? this.canFilter() && !this.practice()
        : this.canFilter()
          ? this.onlyToday()
          : this.source() === 'today'),
  );
  sourceName = computed(
    () =>
      this.assignment()?.title ??
      (this.source() === 'lesson' && !this.selected().length
        ? this.lessonName()
        : this.sources().find((s) => s.id === this.source())!.name),
  );
  direction = computed<Direction>(() => {
    const f = this.format();
    return f === 'pairs' ? 'both' : f === 'audio' ? 'k' : f === 'quiz' ? this.quizDirection() : f;
  });
  audioIds = computed(() => {
    const recordings = this.audio.recordings(this.assignment()?.group);
    const personal = this.audio.personal(this.assignment()?.group);
    return this.scope().filter(
      (id) => recordings.has(id) || personal.has(this.audio.personalKey(id)),
    );
  });
  noAudio = computed(() => this.format() === 'audio' && !this.audioIds().length);
  keys = computed(() => {
    const audio = this.format() === 'audio';
    if (this.assignment() && this.graded()) {
      if (!audio) return this.remaining();
      const available = new Set(this.audioIds());
      return this.remaining().filter((key) => available.has(key.slice(0, -2)));
    }
    return this.study.plan(
      audio ? this.audioIds() : this.scope(),
      this.direction(),
      !this.graded(),
    );
  });
  targets = computed(() => quizTargets(this.study.trainingWords(), this.keys()));
  total = computed(() =>
    this.grammar() ? this.grammarSetup.steps().length : this.targets().length,
  );
  count = computed(() =>
    this.grammar()
      ? this.grammarSetup.count()
      : Math.min(this.total(), this.size() ?? (this.quiz() ? 10 : Infinity)),
  );
  readonly orderedKeys = computed(() => roundKeys(this.keys(), this.targets(), this.count()));
  roundInfo = computed(() => {
    if (this.grammar()) {
      if (!this.count()) return 'Выберите уроки и подходящий вид задания.';
      return this.grammarSetup.mixed()
        ? 'Задания из выбранных тем перемешиваются без повторов.'
        : 'Задания идут по порядку уроков и тем.';
    }
    if (!this.total()) return this.empty();
    const hint =
      this.format() === 'pairs' && this.count() > 5
        ? 'Когда останутся две пары, добавим новые. '
        : this.format() === 'audio'
          ? 'Подойдут только слова с записью. '
          : this.format() === 'both'
            ? 'У одного слова может быть две карточки. '
            : '';
    const order = this.graded()
      ? this.assignment()
        ? 'Дневной лимит не ограничивает задание.'
        : 'Объём занятия не меняет дневной лимит.'
      : this.count() < this.total()
        ? this.shuffleWords()
          ? 'Слова выбираются случайно.'
          : 'Начнём с первых слов подборки.'
        : 'Вся подборка за одно занятие.';
    return hint + this.countText() + ' за занятие. ' + order;
  });
  questionCount = computed(() => this.count() * (this.assignedDirection() === 'both' ? 2 : 1));
  countText = computed(() =>
    this.grammar()
      ? assignmentCount(this.count())
      : this.format() === 'pairs'
        ? quantity(this.count(), 'пара', 'пары', 'пар')
        : this.quiz()
          ? quantity(this.questionCount(), 'вопрос', 'вопроса', 'вопросов')
          : quantity(this.orderedKeys().length, 'карточка', 'карточки', 'карточек'),
  );
  previousLesson = computed(() => {
    const set = new Set(this.targets().map((t) => t.word.lesson));
    const lesson = this.targets()[0]?.word.lesson;
    return set.size === 1 && lesson > 1 ? lesson - 1 : 0;
  });
  scans = computed(() => this.targets().some((t) => !t.word.word));
  empty = computed(() => {
    if (this.noLessons()) return 'Выберите хотя бы один урок в настройках подборки.';
    if (!this.scope().length)
      return this.source() === 'fav'
        ? 'Отметьте слова звёздочкой в словаре.'
        : 'Добавьте свои слова в словаре.';
    if (this.noAudio()) {
      if (this.study.user()?.local)
        return 'Здесь ещё нет записей. Прикрепите аудио после показа ответа на карточке.';
      if (!this.study.online()) return 'Нет сохранённых записей. Подключитесь к интернету.';
      return this.audio.teaching().length && !this.assignment()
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
    if (this.grammar()) {
      return {
        kind: 'grammar',
        steps: this.grammarSetup.round(),
        mixed: this.grammarSetup.mixed(),
      };
    }
    const shuffleWords = this.shuffleWords();
    const count = this.count();
    // В плановом занятии отбираем слова в порядке очереди до перемешивания.
    const targets = this.graded() ? this.targets().slice(0, count) : this.targets();
    if (this.format() === 'pairs') {
      const pool = shuffleWords && count < targets.length ? shuffle(targets) : targets;
      return {
        kind: 'pairs',
        words: pool.slice(0, count).map((t) => t.word),
        shuffleWords,
      };
    }
    const assignment = this.assignment();
    if (this.quiz()) {
      return {
        kind: 'quiz',
        assignment,
        plan: {
          entries: this.study.trainingWords(),
          targets,
          limit: count,
          shuffleWords,
          previous: !!this.previousLesson() && this.previous(),
          double: assignment?.direction === 'both',
        },
      };
    }
    return {
      kind: 'cards',
      assignment,
      plan: {
        keys: shuffleWords ? shuffledKeys(targets, count) : this.orderedKeys(),
        title: this.sourceName(),
        free: !this.graded(),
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
