import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { Assignment } from '../../../core/domain/cloud';
import { catalog } from '../../books/domain/book';
import { Remark } from '../../review/ui/remark';
import {
  quizContext,
  previewFormats,
  reviewWords,
  listeningCategory,
} from '../../review/ui/review-progress';
import { CardAudio } from '../../training/application/card-audio';
import { quizTargets } from '../../training/domain/quiz';
import { Direction } from '../../training/domain/study';
import { ChoiceQuiz } from '../../training/ui/choice-quiz';
import { Flashcards } from '../../training/ui/flashcards';
import { Pairs } from '../../training/ui/pairs';
import type { Round } from '../../training/ui/session';
import { directionNames } from './assignment-info';
import { StudentAssignment } from './student-assignment';

@Component({
  selector: 'kb-student-preview',
  imports: [StudentAssignment, Remark, Flashcards, ChoiceQuiz, Pairs],
  templateUrl: './student-preview.html',
  host: { class: 'stack' },
  styles: `
    :host {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .banner {
      background: var(--mint);
      color: var(--green);
      padding: 12px 16px;
      border-radius: 14px;
    }
    .banner.training {
      position: sticky;
      top: var(--header-height);
      z-index: 2;
      padding: 6px 10px;
    }
    @media (max-width: 640px) {
      .training {
        font-size: 13px;
        flex-wrap: nowrap;
      }
      .training .outline {
        font-size: 13px;
        padding: 8px;
      }
      .training small {
        display: none;
      }
      kb-flashcards {
        --session-height: calc(100dvh - var(--header-height) - 189px - env(safe-area-inset-bottom));
      }
    }
    .banner small {
      display: block;
    }
    [hidden] {
      display: none !important;
    }
    .modes {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(190px, 100%), 1fr));
      gap: 10px;
    }
    .modes button {
      height: auto;
      white-space: normal;
    }
    kb-student-assignment {
      min-width: 0;
    }
  `,
})
export class StudentPreview {
  readonly assignment = input.required<Assignment>();
  readonly lessonOnly = input(false);
  private readonly audio = inject(CardAudio);
  private readonly remark = viewChild.required(Remark);
  private readonly quiz = viewChild(ChoiceQuiz);
  private readonly cards = viewChild(Flashcards);
  private readonly pairs = viewChild(Pairs);
  private readonly banner = viewChild.required<ElementRef<HTMLElement>>('banner');
  readonly answers = signal(new Set<string>());
  readonly round = signal<Round | null>(null);
  readonly menu = signal(false);
  readonly directions = directionNames;
  readonly formats = computed(() => previewFormats(this.assignment().direction, this.lessonOnly()));
  readonly labels = {
    k: 'Слово → перевод',
    r: 'Перевод → слово',
    both: 'В обе стороны',
    quiz: 'Выбор ответа',
    pairs: 'Пары',
    audio: 'Аудирование',
  };
  readonly selection = computed(() => reviewWords(this.assignment().words));
  readonly words = computed(() => this.selection().words);
  readonly listening = computed(() => {
    const recordings = this.audio.recordings(this.assignment().group || 'book');
    return this.words().filter((w) => recordings.has(w.id));
  });
  credit(key: string) {
    this.answers.update((keys) => new Set(keys).add(key));
  }
  showMenu(open: boolean) {
    this.menu.set(open);
    this.round.set(null);
    this.banner().nativeElement.scrollIntoView({ block: 'start' });
  }
  start(format: Direction | 'quiz' | 'audio' | 'pairs') {
    const a = this.assignment();
    const words = format === 'audio' ? this.listening() : this.words();
    if (!words.length) return;
    if (format === 'pairs') {
      this.round.set({ kind: 'pairs', words });
      this.banner().nativeElement.scrollIntoView({ block: 'start' });
      return;
    }
    const direction = format === 'quiz' ? a.direction : format === 'audio' ? 'k' : format;
    const keys = (direction === 'both' ? ['k', 'r'] : [direction]).flatMap((side) =>
      words.map((w) => w.id + ':' + side),
    );
    if (format === 'quiz') {
      this.round.set({
        kind: 'quiz',
        plan: {
          entries: catalog,
          targets: quizTargets(words, keys),
          limit: words.length,
          previous: new Set(words.map((w) => w.lesson)).size === 1 && words[0].lesson > 1,
          double: a.direction === 'both',
        },
      });
    } else {
      this.round.set({
        kind: 'cards',
        plan: {
          keys,
          title: a.title || 'Черновик',
          free: format === 'audio' && this.lessonOnly(),
          listening: format === 'audio',
        },
      });
    }
    this.banner().nativeElement.scrollIntoView({ block: 'start' });
  }
  report(task?: number) {
    const a = this.assignment();
    const title =
      (this.lessonOnly() ? 'Урок ' + a.lesson : 'Задание') + ' · ' + (a.title || 'Черновик') + '\n';
    const quiz = this.quiz();
    const question = quiz?.question();
    const cards = this.cards();
    const word = cards?.current();
    const pairs = this.pairs();
    const remark = this.remark();
    if (question && quiz) {
      remark.show(
        question.target,
        title + quizContext(question, quiz.selected()),
        'Неверный правильный ответ',
      );
    } else if (cards && word) {
      const kind = cards.plan().listening
        ? 'Аудирование'
        : directionNames[cards.forward() ? 'k' : 'r'];
      const category =
        cards.plan().listening || cards.lastTake
          ? listeningCategory(cards.takes(), cards.lastTake?.id)
          : 'Слово или перевод';
      remark.show(word, title + kind, category);
    } else if (pairs && pairs.active().length) {
      const first = pairs.active().find((w) => w.id === pairs.first()?.id);
      const context =
        title +
        'Пары\n' +
        pairs
          .active()
          .map((w) => w.word + ' — ' + w.ru)
          .join('\n');
      if (first) remark.show(first, context, 'Ошибка в упражнении');
      else remark.showExercise(a.lesson, context);
    } else {
      remark.showExercise(
        a.lesson,
        title +
          (task !== undefined ? 'Пункт ' + (task + 1) + ' · ' + a.tasks[task] : 'Материал целиком'),
      );
    }
  }
}
