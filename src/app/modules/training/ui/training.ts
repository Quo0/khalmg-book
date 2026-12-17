import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from '../../../core/application/study.service';
import { Player } from '../../materials/application/player';
import { ChoiceQuiz } from './choice-quiz';
import { Scan } from '../../books/ui/scan';
import { Direction } from '../domain/study';
import { lessons, Entry } from '../../books/domain/book';

const labels = ['Снова', 'Трудно', 'Хорошо', 'Легко'];
function interval(ms: number) {
  const min = Math.round(ms / 60000);
  if (min < 60) return Math.max(1, min) + ' мин';
  if (min < 1440) return Math.round(min / 60) + ' ч';
  return Math.round(min / 1440) + ' дн.';
}

@Component({
  imports: [RouterLink, FormsModule, Scan, ChoiceQuiz],
  template: `
    @if (!quizActive()) {
      <div class="heading">
        <h1>Тренировка</h1>
        @if (started()) {
          <button class="outline" (click)="finish()">Завершить</button>
        }
      </div>
      @if (!started()) {
        <div class="compact tabs" role="group" aria-label="Режим тренировки">
          <button
            class="grow"
            [class.active]="!quiz()"
            [attr.aria-pressed]="!quiz()"
            (click)="quiz.set(false)"
          >
            <i class="pi pi-clone"></i> Карточки
          </button>
          <button
            class="grow"
            [class.active]="quiz()"
            [attr.aria-pressed]="quiz()"
            (click)="quiz.set(true)"
          >
            <i class="pi pi-list-check"></i> Выбор ответа
          </button>
        </div>
      }
    }
    @if (quiz()) {
      <kb-choice-quiz
        [initialLesson]="lesson()"
        [assignment]="assignment"
        [(active)]="quizActive"
      />
    } @else if (!started()) {
      <div class="box stack compact">
        <h2>{{ assignment?.title || 'Выберите слова' }}</h2>
        @if (!assignment) {
          <label
            >Подборка<select [(ngModel)]="lesson">
              <option value="">Моя очередь</option>
              <option value="fav">Избранное</option>
              <option value="custom">Мои слова</option>
              @for (s of lessons; track s.id) {
                <option [value]="s.lesson">Урок {{ s.lesson }} · {{ s.title }}</option>
              }
            </select></label
          >
          <label
            >Направление<select [(ngModel)]="direction">
              <option value="both">В обе стороны</option>
              <option value="k">Калмыцкий → русский</option>
              <option value="r">Русский → калмыцкий</option>
            </select></label
          >
        }
        @if (!assignment || assignment.direction === 'k') {
          <label
            ><input type="checkbox" [(ngModel)]="listening" /> Аудирование · только слова с
            записью</label
          >
        }
        @if (listening()) {
          <small
            >Выберите практику для повторения всех записей. Прикрепить файл можно после показа
            ответа.</small
          >
        }
        <div class="tabs">
          <button [class.active]="!free()" (click)="free.set(false)">По расписанию</button
          ><button [class.active]="free()" (click)="free.set(true)">Практика</button>
        </div>
        <p class="muted">
          {{
            free()
              ? 'Все выбранные карточки без изменения расписания и зачёта.'
              : 'Сначала повторения, затем до ' +
                study.limit() +
                ' новых слов в день. У каждой стороны своё расписание.'
          }}
        </p>
        @if (hasScans()) {
          <small>Карточки из сканов. Проверьте раздел в загрузках перед работой без сети.</small>
        }
        <button class="primary" [disabled]="!plan().length" (click)="start()">
          Начать · {{ plan().length }} карт.
        </button>
        @if (!plan().length) {
          <p>Сейчас очередь пуста. Можно выбрать другую подборку или свободную практику.</p>
        }
      </div>
    } @else {
      <div class="compact stack">
        <div class="bar">
          <small>{{ free() ? 'Свободная практика' : 'FSRS · Сегодня' }}</small><b
            >{{ index() }} / {{ queue().length }}</b
          >
        </div>
        <progress [value]="index()" [max]="queue().length"></progress>
        @if (current(); as w) {
          <section class="box flashcard">
            <div class="bar">
              <a class="link" [routerLink]="['/read', w.page]"
                >{{ w.lesson ? 'Урок ' + w.lesson + ' · стр. ' + w.page : 'Моё слово' }} ↗</a
              >
              <button class="icon" aria-label="В избранное" (click)="study.toggle(w.id)">
                <i
                  [class]="study.favorites().includes(w.id) ? 'pi pi-star-fill' : 'pi pi-star'"
                ></i>
              </button>
            </div>
            <small>{{ side() === 'k' ? 'Переведите на русский' : 'Вспомните по-калмыцки' }}</small>
            @if (listening() && !revealed()) {
              <button class="action" (click)="listen(w)">▶ Послушать</button>
            } @else if (w.word) {
              <h2 class="prompt">{{ side() === 'k' ? w.word : w.ru }}</h2>
            } @else {
              <kb-scan [entry]="w" [side]="side()" />
            }
            @if (revealed()) {
              <hr />
              @if (w.word) {
                <h2>{{ side() === 'k' ? w.ru : w.word }}</h2>
                <p>{{ w.ipa ? '[' + w.ipa + ']' : '' }} {{ w.pos }}</p>
              } @else {
                <kb-scan [entry]="w" />
              }
              <div class="bar wrap">
                @if (player.names().includes(audioKey(w))) {
                  <button class="link" (click)="listen(w)">▶ Запись</button>
                }
                <label class="link"
                  >Прикрепить аудио<input
                    type="file"
                    accept="audio/*"
                    hidden
                    (change)="attach($event, w)"
                /></label>
              </div>
            }
          </section>
          @if (!revealed()) {
            <button class="primary" (click)="reveal()">Показать ответ</button>
          } @else if (free()) {
            <button class="primary" (click)="index.set(index() + 1); revealed.set(false)">
              Дальше →
            </button>
          } @else {
            <div class="grades">
              @for (l of labels; track l; let i = $index) {
                <button class="outline" [disabled]="busy()" (click)="rate(i + 1)">
                  <b>{{ l }}</b><small>{{ times[i] }}</small>
                </button>
              }
            </div>
          }
        } @else {
          <div class="box stack">
            <h2>Подход завершён</h2>
            <p>Карточек просмотрено — {{ index() }}</p>
            <button class="primary" (click)="finish()">К выбору слов</button
            ><a class="link" routerLink="/">На главную →</a>
          </div>
        }
        @if (last()) {
          <button class="link" [disabled]="busy()" (click)="undo()">↶ Отменить ответ</button>
        }
      </div>
    }
  `,
})
export class Training {
  study = inject(StudyService);
  private params = inject(ActivatedRoute).snapshot.queryParams;
  assignment = this.study
    .myWork()
    .find(
      (a) => a.id === this.params['assignment'] && a.group === (this.params['group'] ?? 'local'),
    );
  lesson = signal<string>(this.params['lesson'] ?? '');
  direction = signal<Direction>(this.assignment?.direction ?? 'both');
  lessons = lessons;
  labels = labels;
  free = signal(false);
  quiz = signal(this.params['mode'] === 'quiz');
  quizActive = signal(false);
  started = signal(false);
  revealed = signal(false);
  busy = signal(false);
  last = signal('');
  private ids = computed(() => {
    if (this.assignment) return this.assignment.words;
    const lesson = this.lesson();
    if (!lesson) return this.study.enrolled();
    return this.study
      .words()
      .filter((w) =>
        lesson === 'fav'
          ? this.study.favorites().includes(w.id)
          : w.lesson === (lesson === 'custom' ? 0 : Number(lesson)),
      )
      .map((w) => w.id);
  });
  hasScans = computed(() => this.study.words().some((w) => !w.word && this.ids().includes(w.id)));
  player = inject(Player);
  listening = signal(false);
  constructor() {
    void this.player.refresh();
  }
  audioKey(w: Entry) {
    return 'Аудиокарточка · ' + w.id;
  }
  listen(w: Entry) {
    void this.study.run(() => this.player.open(this.audioKey(w)));
  }
  attach(event: Event, w: Entry) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) void this.study.run(() => this.player.add(file, this.audioKey(w)));
  }
  plan = computed(() =>
    this.study.plan(
      this.listening()
        ? this.ids().filter((id) => this.player.names().includes('Аудиокарточка · ' + id))
        : this.ids(),
      this.listening() ? 'k' : this.direction(),
      this.free(),
    ),
  );
  queue = signal<string[]>([]);
  index = signal(0);
  key = computed(() => (this.started() ? this.queue()[this.index()] : ''));
  current = computed<Entry | undefined>(() =>
    this.study.words().find((w) => w.id === this.key()?.slice(0, -2)),
  );
  side = computed((): 'k' | 'r' => (this.key()?.endsWith(':k') ? 'k' : 'r'));
  times: string[] = [];
  private at = 0;
  start() {
    this.queue.set(this.plan());
    this.index.set(0);
    this.revealed.set(false);
    this.started.set(true);
  }
  finish() {
    this.last.set('');
    this.started.set(false);
    this.study.now.set(Date.now());
  }
  reveal() {
    this.at = Date.now();
    const key = this.key();
    if (!this.free())
      this.times = this.labels.map((_, i) =>
        interval(
          this.study.scheduler.next(
            key,
            this.study.state().cards[key],
            this.at,
            i + 1,
            this.study.retention(),
          ).due - this.at,
        ),
      );
    this.revealed.set(true);
  }
  async rate(grade: number) {
    if (this.busy() || !this.revealed()) return;
    this.busy.set(true);
    try {
      if (this.listening()) this.player.stop();
      this.last.set(await this.study.grade(this.key(), grade, Date.now(), this.assignment));
      this.index.update((i) => i + 1);
      this.revealed.set(false);
    } catch (e) {
      this.study.fail(e);
    } finally {
      this.busy.set(false);
    }
  }
  async undo() {
    if (!this.last() || this.busy()) return;
    this.busy.set(true);
    try {
      await this.study.undo(this.last());
      this.index.update((i) => i - 1);
      this.last.set('');
      this.revealed.set(false);
    } catch (e) {
      this.study.fail(e);
    } finally {
      this.busy.set(false);
    }
  }
}
