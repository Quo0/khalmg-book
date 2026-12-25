import { watchDraft, Workspace } from '../../../core/application/workspace';
import { RouteTabs, routeTabs } from '../../../core/ui/route-tabs';
import { Component, inject, computed, effect, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NoteEditor } from '../../questions/ui/note-editor';
import { QuestionList } from '../../questions/ui/question-list';
import { VoiceRecorder } from '../application/voice-recorder';
import { Player } from '../application/player';
import { StudyService } from '../../../core/application/study.service';
@Component({
  providers: [VoiceRecorder],
  imports: [RouteTabs, RouterLink, NoteEditor, QuestionList],
  template: `
    <div class="heading">
      <h1>Моё</h1>
      <a class="outline" routerLink="/group" [queryParams]="{ mode: 'learn' }"
        >{{ workspace.studentGroupLabel() }} →</a
      >
    </div>
    <kb-route-tabs [tabs]="sections" />
    @if (mode() === 0) {
      @if (items().length) {
        <a class="link" routerLink="/train" [queryParams]="{ lesson: 'fav' }"
          >Тренировать избранные слова →</a
        >
      }
      <div class="box list">
        @for (it of items(); track it.key) {
          <div class="row">
            <a class="grow" [routerLink]="it.url" [queryParams]="it.query">{{ it.label }}</a><button
              aria-label="Убрать"
              class="icon"
              (click)="removed = it.key; study.toggle(it.key)"
            >
              <i class="pi pi-star-fill"></i>
            </button>
          </div>
        } @empty {
          <p class="inset">Сохраняйте страницы закладкой, а слова — звёздочкой.</p>
        }
      </div>
      @if (removed) {
        <button class="link" (click)="study.put('fav:' + removed, '1'); removed = ''">
          Отменить удаление
        </button>
      }
    } @else if (mode() === 1) {
      <kb-note-editor #editor [(page)]="page" />
      @for (n of study.notes(); track n.key) {
        <div class="box stack">
          <div class="bar">
            <a class="link" [routerLink]="['/read', n.page]"
              >{{ n.word || '' }} Стр. {{ n.page }} ↗</a
            >
            <small>{{ n.question ? 'Вопрос · сохранён для себя' : 'Личная запись' }}</small>
          </div>
          <p class="note">{{ n.text }}</p>
          <div class="bar wrap">
            <button class="link" (click)="editor.edit(n)">Изменить</button>
            @if (!study.user()?.local) {
              <button class="link" (click)="editor.edit(n, true)">Задать вопрос по записи</button>
            }
            <button (click)="remove(n.key)">Удалить</button>
          </div>
        </div>
      }
    } @else if (mode() === 4 && !study.user()?.local) {
      <kb-question-list />
    } @else if (mode() === 2) {
      <section class="box stack">
        <h2>Записи на устройстве</h2>
        <div class="bar wrap">
          <label class="outline"
            >Добавить аудио<input hidden type="file" accept="audio/*" (change)="attach($event)"
          /></label>
          <button class="primary" (click)="record()">
            {{
              recorder.phase() === 'requesting'
                ? 'Отменить'
                : recorder.busy()
                  ? 'Остановить запись'
                  : 'Записать голос'
            }}
          </button>
        </div>
        @for (name of p.names(); track name) {
          <div class="row">
            <button class="link grow left" (click)="play(name)">▶ {{ name }}</button
            ><button (click)="discard(name)" aria-label="Удалить аудио">
              <i class="pi pi-trash"></i>
            </button>
          </div>
        }
      </section>
    } @else {
      <div class="box stack">
        <h2>Ответов · {{ study.state().history.length }}</h2>
        @for (t of progress(); track t.id) {
          <div class="bar">
            <b>{{ t.id === 'colors' ? 'Цвета' : t.id ? 'Урок ' + t.id : 'Мои слова' }}</b><span
              >к → р {{ t.k }} · р → к {{ t.r }} / {{ t.total }}</span
            >
          </div>
          <progress [value]="t.k + t.r" [max]="t.total * 2"></progress>
        }
      </div>
    }
  `,
})
export class Mine implements OnInit {
  readonly workspace = inject(Workspace);
  study = inject(StudyService);
  readonly tabs = [
    'Избранное',
    'Заметки',
    'Аудио',
    'Прогресс',
    ...(this.study.user()?.local ? [] : ['Вопросы']),
  ];
  p = inject(Player);
  recorder = inject(VoiceRecorder);
  readonly sections = routeTabs(() => this.tabs);
  readonly mode = this.sections.active;
  page = this.study.page();
  removed = '';
  items = computed(() =>
    this.study.favorites().map((key) => {
      const w = this.study.trainingWords().find((w) => w.id === key);
      return w
        ? {
            key,
            label: w.word || 'Урок ' + w.lesson + ' · слово ' + w.number,
            url: '/words',
            query: { lesson: w.topic ?? (w.lesson || -1), row: w.number - 1, q: w.word },
          }
        : { key, label: 'Страница ' + key.slice(1), url: '/read/' + key.slice(1), query: {} };
    }),
  );
  progress = computed(() =>
    [...new Set(this.study.trainingWords().map((w) => w.topic ?? w.lesson))].map((id) => {
      const ws = this.study.trainingWords().filter((w) => (w.topic ?? w.lesson) === id);
      const count = (d: string) =>
        ws.filter((w) => this.study.state().success.has(w.id + ':' + d)).length;
      return { id, total: ws.length, k: count('k'), r: count('r') };
    }),
  );
  ngOnInit() {
    void this.p.refresh();
  }
  remove(key: string) {
    if (confirm('Удалить заметку?')) void this.study.put(key, '');
  }
  attach(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) void this.study.run(() => this.p.add(f, f.name));
  }
  discard(n: string) {
    if (confirm('Удалить аудио с устройства?')) void this.p.remove(n);
  }
  play(n: string) {
    void this.study.run(() => this.p.open(n));
  }
  constructor() {
    watchDraft(() => this.recorder.busy());
    effect(() => {
      if (this.mode() !== 2) {
        if (this.recorder.phase() === 'requesting') this.recorder.cancel();
        else this.recorder.stop();
      }
    });
  }
  record() {
    if (this.recorder.phase() === 'requesting') return this.recorder.cancel();
    if (this.recorder.busy()) return this.recorder.stop();
    this.p.stop();
    void this.study.run(async () => {
      const file = await this.recorder.start();
      if (file?.size) await this.p.add(file, 'Запись ' + new Date().toLocaleString('ru'));
    });
  }
}
