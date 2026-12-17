import { Component, computed, inject } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from '../../../core/application/study.service';
import { LessonMaterials } from '../../materials/ui/materials';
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
  imports: [RouterLink, FormsModule],
  template: `
    <div class="heading">
      <div>
        <p class="eyebrow">Практический курс · Часть I</p>
        <h1>Учебник</h1>
      </div>
      <a class="outline" routerLink="/downloads"><i class="pi pi-download"></i> Загрузки</a>
    </div>
    <div class="tabs">
      @for (label of ['Уроки', 'Фонетика', 'Грамматика', 'Разделы']; track label; let i = $index) {
        <button [class.active]="mode === i" (click)="mode = i">{{ label }}</button>
      }
    </div>
    @if (mode === 1) {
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
      @if (mode === 2) {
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
      @if (mode === 0 && study.classroom().groups.length) {
        <a class="row box" routerLink="/materials">
          <span class="tile mint"><i aria-hidden="true" class="pi pi-paperclip"></i></span>
          <b class="grow">Все материалы</b><span>{{ study.classroom().materials.length }} →</span>
        </a>
      }
      @if (mode === 0) {
        <a class="row box" [routerLink]="['/read', study.page()]"
          ><span class="tile"><i class="pi pi-bookmark"></i></span
          ><b class="grow">Продолжить чтение</b><span>Стр. {{ study.page() }} →</span></a
        >
      }
      <div class="box list">
        @for (s of mode === 3 ? other : lessons; track s.id) {
          <a
            class="row"
            [routerLink]="
              mode === 2
                ? ['/read', s.grammar]
                : s.lesson
                  ? ['/lesson', s.lesson]
                  : ['/read', s.start - 1]
            "
          >
            <span class="tile">{{ s.lesson || '§' }}</span>
            <div class="grow">
              <b>{{ mode === 2 ? s.topic : s.title }}</b><small
                >{{ s.lesson ? 'Урок ' + s.lesson + ' · ' : '' }}Стр.
                {{ mode === 2 ? s.grammar : s.start - 1
                }}{{ mode === 2 ? '' : '–' + (s.end - 1) }}</small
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
  study = inject(StudyService);
  mode = Number(inject(ActivatedRoute).snapshot.queryParams['tab'] || 0);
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
  imports: [RouterLink, LessonMaterials],
  template: ` <a class="link" routerLink="/book">← Учебник</a>
    <div class="heading">
      <div>
        <p class="eyebrow">Урок {{ lesson }} · стр. {{ s.start - 1 }}–{{ s.end - 1 }}</p>
        <h1>{{ s.title }}</h1>
      </div>
      <button class="icon" aria-label="Скачать урок" [disabled]="dl.busy()" (click)="dl.run(s)">
        <i [class]="dl.saved.value().includes(s.id) ? 'pi pi-check' : 'pi pi-download'"></i>
      </button>
    </div>
    <section class="box stack">
      <div class="bar">
        <h2>Слова урока</h2>
        <b>{{ count() }} / {{ words.length }}</b>
      </div>
      <progress [value]="count()" [max]="words.length"></progress>
      <div class="bar wrap">
        <a class="primary" routerLink="/train" [queryParams]="{ lesson }">Тренировать</a>
        <a class="action" routerLink="/train" [queryParams]="{ lesson, mode: 'quiz' }"
          ><i class="pi pi-list-check"></i> Выбор ответа</a
        >
        <a class="outline" routerLink="/words" [queryParams]="{ lesson }">Все слова</a>
        @if (lesson !== 1) {
          <button class="link" (click)="study.put('learn:' + lesson, enabled() ? '' : '1')">
            {{ enabled() ? 'Убрать из ежедневных' : 'Добавить в ежедневные' }}
          </button>
        }
      </div>
    </section>
    @if (study.classroom().groups.length) {
      <kb-lesson-materials [lesson]="lesson" />
    }
    <div class="box list">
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
        <a class="action" routerLink="/exercise">Самопроверка · Эн или тер?</a
        ><a class="link" routerLink="/read/30">Знаете ли вы? История калмыков →</a>
      </div>
    }
    @if (lesson >= 4) {
      <a class="row box" [routerLink]="['/read', controls[lesson - 4]]"
        ><b>Контрольные упражнения</b><span>Стр. {{ controls[lesson - 4] }} →</span></a
      >
    }
    <a routerLink="/group" class="link">Задания и материалы группы →</a>`,
})
export class Lesson {
  study = inject(StudyService);
  dl = inject(Downloads);
  private route = inject(ActivatedRoute);
  s = lessons.find((x) => x.lesson === Number(this.route.snapshot.params['id'])) ?? lessons[0];
  lesson = this.s.lesson!;
  words = this.study.words().filter((w) => w.lesson === this.lesson);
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
  template: ` <div class="heading">
      <h1>Загрузки</h1>
      <a class="link" routerLink="/book">Учебник →</a>
    </div>
    <div class="box stack">
      <h2>ПККЯ · Часть I</h2>
      <p>{{ dl.saved.value().length }} из {{ sections.length }} разделов на устройстве</p>
      <div role="status">
        @if (dl.offline.isLoading()) {
          <small>Подготовка приложения к работе без сети… Пока оставайтесь онлайн.</small>
        } @else if (dl.offline.value()) {
          <small><i class="pi pi-check-circle"></i> Приложение готово к работе без сети</small>
        } @else {
          <small>Готовность к работе без сети не подтверждена.</small>
          <button type="button" class="link" (click)="dl.offline.reload()">
            Проверить ещё раз
          </button>
        }
      </div>
      <progress [max]="sections.length" [value]="dl.saved.value().length"></progress>
      <div class="bar wrap">
        <button class="primary" [disabled]="dl.busy()" (click)="dl.run()">
          {{ dl.busy() ? 'Загрузка…' : 'Скачать книгу' }}
        </button>
        <label class="outline"
          >Выбрать PDF<input hidden type="file" accept="application/pdf" (change)="pick($event)"
        /></label>
        <button class="link" [disabled]="dl.busy()" (click)="dl.clear()">Удалить книгу</button>
      </div>
      <small
        >Откройте «ПККЯ часть 1.pdf» с устройства или скачайте подготовленные разделы. Для цельного
        файла удаление доступно сразу для всей книги.</small
      >
    </div>
    <div class="box list">
      @for (s of sections; track s.id) {
        <button class="row" [disabled]="dl.busy()" (click)="dl.run(s)">
          <span>{{ s.lesson ? 'Урок ' + s.lesson + ' · ' : '' }}{{ s.title }}</span
          ><i
            [class]="dl.saved.value().includes(s.id) ? 'pi pi-check-circle' : 'pi pi-download'"
          ></i>
        </button>
      }
    </div>`,
})
export class DownloadPage {
  dl = inject(Downloads);
  sections = sections;
  pick(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) void this.dl.import(f);
  }
}
