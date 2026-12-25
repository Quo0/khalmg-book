import { Workspace, watchDraft } from '../../../core/application/workspace';
import { Component, inject, computed, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from '../../../core/application/study.service';
import { lessons, specialLetters, Entry } from '../domain/book';
import { colors } from '../domain/colors';
import { Scan } from './scan';
import { Remark } from '../../review/ui/remark';
import { CardPhoto } from '../../training/ui/card-photo';
import { GameLink } from '../../training/ui/game-link';
import { lotus } from '../../training/ui/games';
import { cardIllustration } from '../../training/ui/illustrations';
import { WordAudioComposer } from '../../training/ui/word-audio-composer';

@Component({
  imports: [
    FormsModule,
    RouterLink,
    Scan,
    NgTemplateOutlet,
    Remark,
    WordAudioComposer,
    CardPhoto,
    GameLink,
  ],
  styleUrl: './words.scss',
  template: `
    <div class="heading">
      <h1>Словарь</h1>
      @if (workspace.student()) {
        <button class="outline" (click)="adding = !adding">
          {{ adding ? 'Закрыть' : '+ Слово' }}
        </button>
      }
    </div>
    @if (adding && workspace.student()) {
      <form class="box stack" (submit)="$event.preventDefault(); add()">
        <label>Калмыцкое слово<input required [(ngModel)]="word" name="word" /></label>
        <div class="letters">
          @for (c of letters; track c) {
            <button type="button" (click)="word += c">{{ c }}</button>
          }
        </div>
        <label>Перевод<input required [(ngModel)]="ru" name="ru" /></label>
        <label>Транскрипция<input [(ngModel)]="ipa" name="ipa" /></label>
        <button class="primary">Добавить в обучение</button>
      </form>
    }
    <div class="bar wrap" [class.color-actions]="lesson() === 'colors' && workspace.student()">
      <select
        aria-label="Урок"
        [(ngModel)]="lesson"
        (ngModelChange)="q.set(''); idx.set(0)"
        class="grow"
      >
        <option value="0">Текстовые карточки</option>
        @if (workspace.student()) {
          <option value="-1">Мои слова</option>
          <option value="colors">Цвета</option>
        }
        @for (s of lessons; track s.id) {
          <option [value]="s.lesson">Урок {{ s.lesson }} · {{ s.title }}</option>
        }
      </select>
      @if (lesson() === 'colors' && workspace.student()) {
        <a
          [kbGameLink]="lotus"
          [routerLink]="['/train', lotus.path]"
          [queryParams]="{ from: 'words' }"
        ></a>
      }
      @if (!workspace.admin()) {
        <a
          class="primary"
          routerLink="/train"
          [queryParams]="{ lesson: +lesson() === -1 ? 'custom' : lesson() === '0' ? '' : lesson() }"
          >{{ workspace.teacher() ? 'Карточки' : 'Тренировать' }}</a
        >
      }
    </div>
    @if (workspace.teacher()) {
      <kb-remark />
      <kb-word-audio-composer />
    }
    <ng-template #actions let-w>
      <div class="word-actions">
        <button
          class="mint"
          aria-haspopup="dialog"
          [attr.aria-label]="'Оставить замечание · ' + w.word + ' · Урок ' + w.lesson"
          (click)="remark().show(w)"
        >
          <i class="pi pi-flag" aria-hidden="true"></i>Замечание
        </button>
        <button
          aria-haspopup="dialog"
          [attr.aria-label]="'Добавить произношение · ' + w.word + ' · Урок ' + w.lesson"
          [disabled]="study.syncing() && !study.classroom().wordAudio"
          (click)="composer().show(w)"
        >
          <i class="pi pi-microphone" aria-hidden="true"></i>Произношение
        </button>
      </div>
    </ng-template>
    @if (scans()) {
      @if (words()[idx()]; as w) {
        <div class="box stack">
          <div class="bar">
            <b>Фрагмент {{ idx() + 1 }} из {{ words().length }}</b>
            @if (workspace.student()) {
              <button aria-label="Избранное" class="icon" (click)="study.toggle(w.id)">
                <i [class]="star(w)"></i>
              </button>
            }
          </div>
          <kb-scan [entry]="w" />
          @if (workspace.teacher()) {
            <ng-container *ngTemplateOutlet="actions; context: { $implicit: w }" />
          }
          <div class="bar">
            <button class="outline" [disabled]="idx() === 0" (click)="idx.set(idx() - 1)">←</button
            ><a class="link" [routerLink]="['/read', w.page]">Стр. {{ w.page }}</a
            ><button
              class="outline"
              [disabled]="idx() >= words().length - 1"
              (click)="idx.set(idx() + 1)"
            >
              →
            </button>
          </div>
          <small>Оригинал из учебника. Текстовая расшифровка этого урока ещё не проверена.</small>
        </div>
      }
    } @else {
      <div class="stack">
        <input
          type="search"
          aria-label="Поиск"
          placeholder="Поиск по слову или переводу"
          [(ngModel)]="q"
        />
        <div class="letters">
          @for (c of letters; track c) {
            <button (click)="q.set(q() + c)">{{ c }}</button>
          }
          <a class="link" routerLink="/read/254">Словарь в книге ↗</a>
        </div>
      </div>
      @if (lesson() === 'colors' && workspace.student()) {
        <div class="palette" role="list" aria-label="Цвета">
          @for (w of words(); track w.id) {
            <div class="box color" role="listitem">
              <kb-card-photo [id]="w.id" [thumbnail]="true" />
              <div class="grow">
                <b lang="xal">{{ w.word }}</b>
                <small>{{ w.ru }}</small>
              </div>
              <button
                class="icon"
                [attr.aria-label]="'Избранное · ' + w.word"
                [attr.aria-pressed]="study.favorites().includes(w.id)"
                (click)="study.toggle(w.id)"
              >
                <i [class]="star(w)"></i>
              </button>
            </div>
          } @empty {
            <p>Слов не найдено</p>
          }
        </div>
      } @else {
        <div class="box list">
          @for (w of words(); track w.id) {
            @let photo = cardIllustration(w);
            <div class="row" [class.teacher-row]="workspace.teacher()">
              <button
                class="grow left word"
                [attr.aria-expanded]="open === w.id"
                (click)="open = open === w.id ? '' : w.id"
              >
                @if (photo) {
                  @defer (on viewport) {
                    <kb-card-photo
                      class="thumb"
                      aria-hidden="true"
                      [thumbnail]="true"
                      [id]="photo"
                    />
                  } @placeholder {
                    <span class="thumb" aria-hidden="true"></span>
                  }
                }
                <span class="grow">
                  <b class="term" lang="xal">{{ w.word }}</b>
                  <span class="muted">{{ w.ipa ? '[' + w.ipa + ']' : '' }}</span>
                  <small>{{ w.ru }}</small>
                </span>
              </button>
              @if (workspace.student()) {
                @if (study.state().success.has(w.id + ':k')) {
                  <i class="pi pi-check"></i>
                }
                <button class="icon" aria-label="Избранное" (click)="study.toggle(w.id)">
                  <i [class]="star(w)"></i>
                </button>
              } @else if (workspace.teacher()) {
                <ng-container *ngTemplateOutlet="actions; context: { $implicit: w }" />
              }
            </div>
            @if (open === w.id) {
              <div class="inset details">
                @if (photo) {
                  <kb-card-photo [id]="photo" />
                }
                <div class="stack grow">
                  @if (w.pos) {
                    <span>{{ w.pos }}</span>
                  }
                  <a class="link" [routerLink]="['/read', w.page]">Открыть стр. {{ w.page }} →</a>
                  @if (w.crop) {
                    <kb-scan [entry]="w" />
                  }
                  @if (workspace.student()) {
                    <input placeholder="Моя заметка" [(ngModel)]="memo" /><button
                      class="outline"
                      (click)="
                        study.addNote({ page: w.page, word: w.word, text: memo, question: false });
                        memo = '';
                        open = ''
                      "
                    >
                      Сохранить
                    </button>
                  }
                </div>
              </div>
            }
          } @empty {
            <p class="inset">Слов не найдено</p>
          }
        </div>
      }
    }
  `,
})
export class Words {
  readonly lotus = lotus;
  readonly cardIllustration = cardIllustration;
  readonly workspace = inject(Workspace);
  readonly remark = viewChild.required(Remark);
  readonly composer = viewChild.required(WordAudioComposer);
  constructor() {
    watchDraft(
      () =>
        !!(
          this.memo.trim() ||
          (this.adding && (this.word.trim() || this.ru.trim() || this.ipa.trim()))
        ),
    );
  }
  study = inject(StudyService);
  private params = inject(ActivatedRoute).snapshot.queryParams;
  lessons = lessons;
  letters = specialLetters;
  adding = false;
  word = '';
  ru = '';
  ipa = '';
  open = '';
  memo = '';
  q = signal<string>(this.params['q'] ?? '');
  idx = signal(Number(this.params['row'] ?? 0));
  lesson = signal<string>(this.params['lesson'] ?? '0');
  words = computed(() => {
    const lesson = this.lesson();
    const words =
      lesson === 'colors' && this.workspace.student()
        ? colors
        : this.study
            .words()
            .filter((w) => this.workspace.student() || !!w.lesson)
            .filter((w) => (lesson === '0' ? !!w.word : w.lesson === Math.max(0, +lesson)));
    return words.filter((w) =>
      (w.word + ' ' + w.ru).toLowerCase().includes(this.q().trim().toLowerCase()),
    );
  });
  scans = computed(() => this.words().some((w) => !w.word));
  star(w: Entry) {
    return this.study.favorites().includes(w.id) ? 'pi pi-star-fill' : 'pi pi-star';
  }
  async add() {
    if (!this.word.trim() || !this.ru.trim()) return;
    const id = crypto.randomUUID();
    const w: Entry = {
      id,
      word: this.word.trim(),
      ru: this.ru.trim(),
      ipa: this.ipa,
      pos: '',
      lesson: 0,
      page: this.study.page(),
      number: 0,
    };
    await this.study.put('custom:' + id, JSON.stringify(w));
    this.adding = false;
    this.lesson.set('-1');
    this.q.set('');
    this.word = this.ru = this.ipa = '';
  }
}
