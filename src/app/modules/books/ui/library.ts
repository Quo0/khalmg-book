import { Workspace } from '../../../core/application/workspace';
import { RouteTabs, routeTabs } from '../../../core/ui/route-tabs';
import { Component, computed, inject, signal } from '@angular/core';
import { Assignment } from '../../../core/domain/cloud';
import { TeacherReview } from '../../groups/ui/teacher-review';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from '../../../core/application/study.service';
import { LessonMaterials } from '../../materials/ui/materials';
import { Player } from '../../materials/application/player';
import tracks from '../../../../../public/audio/pkkya-1/index.json';
import { Downloads } from '../application/downloads';
import {
  alphabet,
  controls,
  referencePages,
  exercisePages,
  grammarOne,
  lessons,
  sections,
} from '../domain/book';

@Component({
  imports: [RouteTabs, RouterLink, FormsModule],
  template: `
    <div class="heading">
      <div>
        <p class="eyebrow">Практический курс · Часть I</p>
        <h1>Учебник</h1>
      </div>
      <a class="outline" routerLink="/downloads"><i class="pi pi-download"></i> Учебник офлайн</a>
    </div>
    <kb-route-tabs [tabs]="sections" />
    @if (mode() === 1) {
      <div class="box stack">
        <div class="bar">
          <h2>Алфавит</h2>
          <a class="link" routerLink="/read/9">Стр. 9 ↗</a>
        </div>
        <div class="alphabet">
          @for (letter of alphabet; track letter[0]) {
            <button [class.special]="'әөүһҗң'.includes(letter[0])" (click)="selected = letter">
              {{ letter[0].toUpperCase() }}{{ letter[0] }}
            </button>
          }
        </div>
        <div class="bar">
          <h2>{{ selected[0].toUpperCase() }} {{ selected[0] }}</h2>
          <span>[{{ selected[1].replace('_', ' ') }}]</span
          ><a class="link" [routerLink]="['/words']" [queryParams]="{ q: selected[0] }"
            >Примеры →</a
          >
        </div>
      </div>
      @for (t of sounds; track t.p) {
        <a class="row box" [routerLink]="['/read', t.p]"
          ><b>{{ t.t }}</b
          ><small>Стр. {{ t.p }} →</small></a
        >
      }
    } @else {
      @if (mode() === 2) {
        <a class="row box" routerLink="/read/304"
          ><b>Грамматический справочник</b><span>304–321 →</span></a
        >
        <details class="box">
          <summary>Темы справочника</summary>
          @for (item of refs; track item[0]) {
            <a class="row" [routerLink]="['/read', item[0]]"
              >{{ item[1] }}<small>{{ item[0] }} →</small></a
            >
          }
        </details>
      }
      @if (mode() === 0 && workspace.groups().length) {
        <a class="row box" routerLink="/materials">
          <span class="tile mint"><i aria-hidden="true" class="pi pi-paperclip"></i></span>
          <b class="grow">Все материалы</b><span>{{ workspace.materials().length }} →</span>
        </a>
      }
      @if (mode() === 0 && workspace.student()) {
        <a class="row box" [routerLink]="['/read', study.page()]"
          ><span class="tile"><i class="pi pi-bookmark"></i></span
          ><b class="grow">Продолжить чтение</b><span>Стр. {{ study.page() }} →</span></a
        >
      }
      <div class="box list">
        @for (s of mode() === 3 ? other : lessons; track s.id) {
          <a
            class="row"
            [routerLink]="
              mode() === 2
                ? ['/read', s.grammar]
                : s.lesson
                  ? ['/lesson', s.lesson]
                  : ['/read', s.start - 1]
            "
          >
            <span class="tile">{{ s.lesson || '§' }}</span>
            <div class="grow">
              <b>{{ mode() === 2 ? s.topic : s.title }}</b><small
                >{{ s.lesson ? 'Урок ' + s.lesson + ' · ' : '' }}Стр.
                {{ mode() === 2 ? s.grammar : s.start - 1
                }}{{ mode() === 2 ? '' : '–' + (s.end - 1) }}</small
              >
            </div>
            <i class="pi pi-chevron-right"></i
          ></a>
        }
      </div>
    }
  `,
})
export class Library {
  readonly workspace = inject(Workspace);
  study = inject(StudyService);
  readonly sections = routeTabs(() => ['Уроки', 'Фонетика', 'Грамматика', 'Разделы']);
  readonly mode = this.sections.active;
  lessons = lessons;
  other = sections.filter((s) => !s.lesson);
  alphabet = alphabet;
  selected = alphabet[1];
  refs = referencePages;
  sounds = [
    { p: 10, t: 'Система гласных' },
    { p: 13, t: 'Гармония гласных и согласные' },
    { p: 14, t: 'Произношение согласных' },
  ];
}
@Component({
  imports: [RouterLink, LessonMaterials, TeacherReview],
  template: ` <a class="link" routerLink="/book">← Учебник</a>
    <div class="heading">
      <div>
        <p class="eyebrow">Урок {{ lesson }} · стр. {{ s.start - 1 }}–{{ s.end - 1 }}</p>
        <h1>{{ s.title }}</h1>
      </div>
      @if (dl.saved.value().ids.includes(s.id)) {
        <a
          class="icon"
          routerLink="/downloads"
          aria-label="Сохранено для чтения офлайн. К загрузкам"
          title="Сохранено для чтения офлайн. К загрузкам"
          ><i class="pi pi-check"></i
        ></a>
      } @else {
        @let label =
          dl.bySection() ? 'Скачать урок для чтения офлайн' : 'Скачать учебник для чтения офлайн';
        <button
          class="icon"
          [attr.aria-label]="label"
          [title]="label"
          [disabled]="dl.busy()"
          (click)="dl.download(s)"
        >
          <i class="pi pi-download"></i>
        </button>
      }
    </div>
    <section class="box stack">
      <div class="bar">
        <h2>Слова урока</h2>
        @if (workspace.student()) {
          <b>{{ count() }} / {{ words.length }}</b>
        } @else {
          <b>{{ words.length }}</b>
        }
      </div>
      @if (workspace.student()) {
        <progress [value]="count()" [max]="words.length"></progress>
      }
      <div class="bar wrap">
        @if (workspace.student()) {
          <a class="primary" routerLink="/train" [queryParams]="{ lesson }">Тренировать</a>
          <a class="action" routerLink="/train" [queryParams]="{ lesson, mode: 'quiz' }"
            ><i class="pi pi-list-check"></i> Выбор ответа</a
          >
        } @else if (workspace.teacher()) {
          <button
            class="primary"
            [attr.aria-expanded]="checking()"
            (click)="checking.set(!checking())"
          >
            <i class="pi pi-check-square" aria-hidden="true"></i>
            {{ checking() ? 'Закрыть проверку' : 'Проверить урок' }}
          </button>
          <a class="outline" routerLink="/train" [queryParams]="{ lesson }">Карточки урока</a>
        }
        <a class="outline" routerLink="/words" [queryParams]="{ lesson }">
          @if (workspace.teacher()) {
            <i class="pi pi-flag" aria-hidden="true"></i>
            <span>Все слова<small>Замечания и озвучка</small></span>
          } @else {
            Все слова
          }
        </a>
        @if (workspace.student() && lesson !== 1) {
          <button class="link" (click)="study.put('learn:' + lesson, enabled() ? '' : '1')">
            {{ enabled() ? 'Убрать из ежедневных' : 'Добавить в ежедневные' }}
          </button>
        }
      </div>
    </section>
    @if (checking() && workspace.teacher()) {
      <kb-teacher-review [assignment]="review" [lessonOnly]="true" />
    }
    @if (workspace.groups().length) {
      <kb-lesson-materials [lesson]="lesson" />
    }
    <div class="box list">
      @if (track; as audio) {
        <div class="row">
          <button class="bar grow" style="text-align: left" (click)="listen()">
            <span class="tile mint">
              <i aria-hidden="true" [class]="listening() ? 'pi pi-pause' : 'pi pi-play'"></i>
            </span>
            <span class="grow">
              <b>{{ listening() ? 'Пауза' : 'Слушать урок' }}</b>
              <small>{{ audio.full ? 'Полная запись' : 'Фрагменты' }} · {{ length }}</small>
            </span>
          </button>
          <a
            class="icon"
            [href]="audio.url"
            download
            aria-label="Скачать аудио урока"
            title="Скачать аудио урока"
            ><i class="pi pi-download" aria-hidden="true"></i
          ></a>
        </div>
      }
      <a class="row" [routerLink]="['/read', s.start - 1]"
        ><i class="pi pi-book"></i><b class="grow">Текст и диалоги</b
        ><span>Стр. {{ s.start - 1 }} →</span></a
      >
      <a class="row" [routerLink]="['/read', s.vocab]"
        ><i class="pi pi-list"></i><b class="grow">Новые слова и имена</b
        ><span>Стр. {{ s.vocab }} →</span></a
      >
      <a class="row" [routerLink]="['/read', s.grammar]"
        ><i class="pi pi-pencil"></i>
        <div class="grow">
          <b>Грамматика</b><small>{{ s.topic }}</small>
        </div>
        <span>Стр. {{ s.grammar }} →</span></a
      >
      @if (lesson === 1) {
        @for (topic of grammar; track topic; let i = $index) {
          <a class="row" [routerLink]="['/read', i === 5 ? 27 : 26]"
            >{{ i + 1 }}. {{ topic }} <span>→</span></a
          >
        }
      }
    </div>
    @if (lesson === 1) {
      <div class="box stack">
        <h2>Упражнения</h2>
        <div class="bar wrap">
          @for (page of exercises; track $index) {
            <a class="outline" [routerLink]="['/read', page]">{{
              ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][$index]
            }}</a>
          }
        </div>
        @if (workspace.student()) {
          <a class="action" routerLink="/exercise">Самопроверка · Эн или тер?</a>
        }
        <a class="link" routerLink="/read/30">Знаете ли вы? История калмыков →</a>
      </div>
    }
    @if (lesson >= 4) {
      <a class="row box" [routerLink]="['/read', controls[lesson - 4]]"
        ><b>Контрольные упражнения</b><span>Стр. {{ controls[lesson - 4] }} →</span></a
      >
    }
    <a routerLink="/group" [queryParams]="{ mode: workspace.groupMode() }" class="link"
      >Задания и материалы группы →</a
    >`,
})
export class Lesson {
  readonly workspace = inject(Workspace);
  study = inject(StudyService);
  dl = inject(Downloads);
  private route = inject(ActivatedRoute);
  s = lessons.find((x) => x.lesson === Number(this.route.snapshot.params['id'])) ?? lessons[0];
  lesson = this.s.lesson!;
  private readonly player = inject(Player);
  readonly track = tracks.find((audio) => audio.lesson === this.lesson);
  readonly listening = computed(() => this.player.key() === this.track?.url && this.player.playing());
  get length() {
    const seconds = Math.round(this.track?.duration ?? 0);
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }
  async listen() {
    if (!this.track) return;
    const { url } = this.track;
    if (this.player.key() === url) return this.player.toggle();
    try {
      await this.player.play(url, 'Урок ' + this.lesson + ' · ' + this.s.title, url);
    } catch {
      if (this.player.key() !== url) return;
      this.player.stop();
      this.study.flash('Не удалось открыть аудио урока. Проверьте подключение и повторите.');
    }
  }
  words = this.study.words().filter((w) => w.lesson === this.lesson);
  readonly checking = signal(false);
  readonly review: Assignment = {
    id: 'lesson-' + this.lesson,
    group: this.route.snapshot.queryParamMap.get('group') ?? '',
    lesson: this.lesson,
    title: this.s.title,
    direction: 'both',
    deadline: '',
    createdAt: 0,
    words: this.words.map((w) => w.id),
    tasks: [],
  };
  enabled = computed(() => this.study.fields()['learn:' + this.lesson] === '1');
  count = computed(
    () =>
      this.words.filter(
        (w) =>
          this.study.state().success.has(w.id + ':k') ||
          this.study.state().success.has(w.id + ':r'),
      ).length,
  );
  controls = controls;
  grammar = grammarOne;
  exercises = exercisePages;
}
@Component({
  imports: [RouterLink],
  template: `
    @let saved = dl.saved.value().ids;
    @let complete = saved.length === sections.length;
    <div class="heading">
      <div>
        <p class="eyebrow">Загрузки</p>
        <h1>Учебник без&nbsp;интернета</h1>
      </div>
      @if (!complete) {
        <a class="link" routerLink="/book">Учебник →</a>
      }
    </div>
    <div class="box stack">
      <h2>ПККЯ · Часть I</h2>
      @if (!complete) {
        <p>
          {{
            dl.bySection()
              ? 'Скачайте весь учебник или отдельные разделы, чтобы читать без интернета.'
              : 'Скачайте учебник, чтобы читать без интернета. Все разделы сохранятся в этом браузере.'
          }}
        </p>
      }
      <div class="bar wrap">
        <p>{{ saved.length }} из {{ sections.length }} разделов на устройстве</p>
        <small role="status">{{ dl.pending() }}</small>
      </div>
      <progress
        aria-label="Сохранено разделов"
        [max]="sections.length"
        [value]="saved.length"
      ></progress>
      <div role="status">
        @if (dl.offline.isLoading()) {
          <small>Готовим приложение к работе без сети. Пока оставайтесь онлайн.</small>
        } @else if (dl.offline.value()) {
          <small><i class="pi pi-check-circle"></i> Приложение готово к работе без сети</small>
        } @else {
          <small>Пока не удалось проверить, откроется ли приложение без интернета.</small>
          <button type="button" class="link" (click)="dl.offline.reload()">
            Проверить ещё раз
          </button>
        }
      </div>
      <div class="bar wrap actions">
        @if (complete) {
          <a class="primary" routerLink="/book"><i class="pi pi-book"></i> Открыть учебник</a>
        } @else {
          <button class="primary" [disabled]="dl.busy()" (click)="dl.download()">
            <i class="pi pi-download"></i> Скачать весь учебник
          </button>
        }
        @if (saved.length) {
          <button class="link" [disabled]="dl.busy()" (click)="dl.clear()">
            Удалить офлайн-копию
          </button>
        }
      </div>
      @if (saved.length) {
        <small>Копия удалится только из кэша этого браузера. {{ dl.preserved() }}</small>
      }
    </div>
    @if (dl.bySection() || complete) {
      <details class="box list" [open]="dl.bySection()">
        <summary class="inset">
          {{ dl.bySection() ? 'Разделы учебника' : 'Сохранённые разделы' }}
        </summary>
        @for (s of sections; track s.id) {
          @let title = (s.lesson ? 'Урок ' + s.lesson + ' · ' : '') + s.title;
          <div class="row">
            @if (saved.includes(s.id)) {
              <i class="pi pi-check-circle" aria-label="Сохранено" role="img"></i>
            }
            <span class="grow">{{ title }}</span>
            @if (dl.bySection() && saved.includes(s.id)) {
              <button
                class="link remove"
                [attr.aria-label]="'Удалить из кэша раздел «' + title + '»'"
                [disabled]="dl.busy()"
                (click)="dl.clear(s)"
              >
                Удалить из кэша
              </button>
            } @else if (dl.bySection()) {
              <button
                class="link"
                [attr.aria-label]="'Скачать раздел «' + title + '»'"
                [disabled]="dl.busy()"
                (click)="dl.download(s)"
              >
                <i class="pi pi-download"></i> Скачать
              </button>
            }
          </div>
        }
      </details>
    }
  `,
  styles: `
    .inset {
      margin: 0;
    }
    .row {
      padding-block: 8px;
      min-height: 60px;
    }
    .row .pi-check-circle {
      color: var(--green);
    }
    .row .grow {
      overflow-wrap: anywhere;
    }
    .link {
      min-height: 44px;
    }
    .remove {
      color: var(--dim);
    }
    @media (max-width: 480px) {
      .actions {
        flex-direction: column;
        align-items: stretch;
        gap: 4px;
      }
    }
  `,
})
export class DownloadPage {
  dl = inject(Downloads);
  sections = sections;
  constructor() {
    // Читалка тоже сохраняет страницы при открытии.
    this.dl.saved.reload();
  }
}
