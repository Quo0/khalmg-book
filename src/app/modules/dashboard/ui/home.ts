import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { Workspace } from '../../../core/application/workspace';
import { TodayWork } from './today-work';
import { InstallPrompt } from '../../../core/ui/install-prompt';
import { catalog, sectionAt } from '../../books/domain/book';

@Component({
  imports: [RouterLink, TodayWork, InstallPrompt],
  template: `
    <div class="heading today">
      <div>
        <p class="eyebrow">{{ date }}</p>
        <h1>Сегодня</h1>
      </div>
      <a class="outline" routerLink="/group" [queryParams]="{ mode: 'learn' }">
        <i
          class="pi"
          [class]="study.user()?.local ? 'pi-calendar' : 'pi-users'"
          aria-hidden="true"
        ></i>
        {{ workspace.studentGroupLabel() }}
        @if (workspace.activeGroups().length > 1) {
          · {{ workspace.activeGroups().length }}
        }
      </a>
    </div>
    <kb-install-prompt placement="home" />
    <kb-today-work />
    <div class="dash">
      <article class="hero">
        <div class="hero-copy">
          <span class="eyebrow">Практический курс · I</span>
          <h2>{{ s()?.lesson ? 'Урок ' + s()?.lesson : s()?.title }}</h2>
          <p>{{ s()?.lesson ? s()?.title + ' · ' : '' }}Страница {{ study.page() }}</p>
          <a class="primary" [routerLink]="['/read', study.page()]"
            ><i class="pi pi-book"></i> Продолжить чтение</a
          >
        </div>
      </article>
      <section class="box daily">
        <div class="bar">
          <h2>Карточки</h2>
          <i class="pi pi-clone"></i>
        </div>
        <div class="bar totals">
          <div class="ring" [style.--progress]="pct() + '%'">
            <strong>{{ done() }}</strong><small>сегодня</small>
          </div>
          <div class="grow stack">
            <div class="bar">
              <span><i class="dot"></i> Повторить</span><b>{{ due() }}</b>
            </div>
            <div class="bar">
              <span><i class="dot yellow"></i> Новые</span><b>{{ fresh() }}</b>
            </div>
          </div>
        </div>
        <a class="action" routerLink="/train">К тренировке <i class="pi pi-arrow-right"></i></a>
      </section>
    </div>

    <div class="dash lower">
      <section class="box list">
        <div class="bar inset">
          <h2>Быстрый доступ</h2>
          <a class="link" routerLink="/book">К учебнику →</a>
        </div>
        @for (item of shortcuts; track item.title) {
          <a class="row" [routerLink]="item.url" [queryParams]="item.query">
            <span class="tile" [class]="item.color"><i [class]="'pi pi-' + item.icon"></i></span>
            <div class="grow">
              <b>{{ item.title }}</b><small>{{ item.desc }}</small>
            </div>
            <i class="pi pi-chevron-right"></i>
          </a>
        }
      </section>
      <section class="box dayword">
        <div class="bar">
          <h2>Слово дня</h2>
          <button class="icon" (click)="study.toggle(word.id)" aria-label="В избранное">
            <i [class]="study.favorites().includes(word.id) ? 'pi pi-star-fill' : 'pi pi-star'"></i>
          </button>
        </div>
        <div class="day-center">
          <h2>{{ word.word }}</h2>
          <span>[{{ word.ipa }}]</span>
          <p>{{ word.ru }}</p>
        </div>
        <a class="link" [routerLink]="['/read', word.page]">Урок 1 · стр. {{ word.page }} ↗</a>
      </section>
    </div>
  `,
  styles: `
    @media (max-width: 580px) {
      .today {
        gap: 6px 16px;
      }
      .today > div {
        display: contents;
      }
      .today .eyebrow {
        flex-basis: 100%;
        margin: 0;
      }
      .today .outline {
        flex: none;
        max-width: 100%;
      }
    }
    @media (max-width: 374px) {
      .today h1 {
        font-size: clamp(27px, 8.5vw, 32px);
      }
      .today .outline {
        padding-inline: 8px;
      }
    }
    @media (max-width: 359px) {
      .today .outline .pi {
        display: none;
      }
    }
  `,
})
export class Home {
  readonly workspace = inject(Workspace);
  study = inject(StudyService);
  s = computed(() => sectionAt(this.study.page()));
  date = new Intl.DateTimeFormat('ru', { weekday: 'long', day: 'numeric', month: 'long' }).format(
    new Date(),
  );
  word = catalog[Math.floor(Date.now() / 86400000) % 38];
  due = computed(() => this.study.queue().filter((k) => this.study.state().cards[k]).length);
  fresh = computed(
    () =>
      new Set(
        this.study
          .queue()
          .filter((k) => !this.study.state().cards[k])
          .map((k) => k.slice(0, -2)),
      ).size,
  );
  done = computed(
    () =>
      new Set(
        this.study
          .state()
          .history.filter((e) => e.at >= new Date(this.study.now()).setHours(0, 0, 0, 0))
          .map((e) => e.key.slice(0, -2)),
      ).size,
  );
  pct = computed(() => 100 * Math.min(1, this.done() / this.study.limit()));
  shortcuts = [
    {
      title: 'Фонетика',
      desc: 'Алфавит и произношение',
      icon: 'volume-up',
      color: 'mint',
      url: '/book',
      query: { tab: 1 },
    },
    {
      title: 'Грамматика',
      desc: 'Правила и таблицы',
      icon: 'list',
      color: 'sand',
      url: '/book',
      query: { tab: 2 },
    },
    {
      title: 'Заметки',
      desc: 'Записи и вопросы преподавателю',
      icon: 'pencil',
      color: 'rose',
      url: '/mine',
      query: { tab: 1 },
    },
  ];
}
