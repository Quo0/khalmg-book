import { Component, inject, computed, OnInit } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { VoiceRecorder } from '../application/voice-recorder';
import { Player } from '../application/player';
import { StudyService } from '../../../core/application/study.service';
@Component({
  providers: [VoiceRecorder],
  imports: [RouterLink, FormsModule],
  template: `
    <div class="heading">
      <h1>Моё</h1>
      <a class="outline" routerLink="/group">Моя группа →</a>
    </div>
    <div class="tabs">
      @for (label of ['Избранное', 'Заметки', 'Аудио', 'Прогресс']; track label; let i = $index) {
        <button [class.active]="mode === i" (click)="changeTab(i)">{{ label }}</button>
      }
    </div>
    @if (mode === 0) {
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
    } @else if (mode === 1) {
      <section class="box stack">
        <textarea [(ngModel)]="text" placeholder="Что важно запомнить?"></textarea>
        <div class="bar wrap">
          <label
            >Стр. <input type="number" min="0" max="328" class="short" [(ngModel)]="page"
          /></label>
          <label><input type="checkbox" [(ngModel)]="question" /> Вопрос преподавателю</label
          ><button
            class="primary"
            [disabled]="!text.trim() || page == null || page < 0 || page > 328"
            (click)="save()"
          >
            Сохранить
          </button>
        </div>
      </section>
      @for (n of study.notes(); track n.key) {
        <div class="box stack">
          <div class="bar">
            <a class="link" [routerLink]="['/read', n.page]"
              >{{ n.word || '' }} Стр. {{ n.page }} ↗</a
            >
            <small>{{ n.question ? 'Вопрос преподавателю' : 'Личная запись' }}</small>
          </div>
          <p class="note">{{ n.text }}</p>
          <div class="bar">
            <button
              class="link"
              (click)="
                editing = n.key; text = n.text; page = n.page; question = n.question; word = n.word
              "
            >
              Изменить</button
            ><button (click)="remove(n.key)">Удалить</button>
          </div>
        </div>
      }
    } @else if (mode === 2) {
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
            <b>{{ t.id ? 'Урок ' + t.id : 'Мои слова' }}</b><span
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
  study = inject(StudyService);
  p = inject(Player);
  recorder = inject(VoiceRecorder);
  mode = Number(inject(ActivatedRoute).snapshot.queryParams['tab'] ?? 0);
  text = '';
  question = false;
  page = this.study.page();
  removed = '';
  editing?: string;
  word?: string;
  items = computed(() =>
    this.study.favorites().map((key) => {
      const w = this.study.words().find((w) => w.id === key);
      return w
        ? {
            key,
            label: w.word || 'Урок ' + w.lesson + ' · слово ' + w.number,
            url: '/words',
            query: { lesson: w.lesson || -1, row: w.number - 1, q: w.word },
          }
        : { key, label: 'Страница ' + key.slice(1), url: '/read/' + key.slice(1), query: {} };
    }),
  );
  progress = computed(() =>
    [...new Set(this.study.words().map((w) => w.lesson))].map((id) => {
      const ws = this.study.words().filter((w) => w.lesson === id);
      const count = (d: string) =>
        ws.filter((w) => this.study.state().success.has(w.id + ':' + d)).length;
      return { id, total: ws.length, k: count('k'), r: count('r') };
    }),
  );
  ngOnInit() {
    void this.p.refresh();
  }
  async save() {
    await this.study.addNote(
      { page: this.page, text: this.text, question: this.question, word: this.word },
      this.editing,
    );
    this.editing = this.word = undefined;
    this.text = '';
    this.question = false;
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
  changeTab(tab: number) {
    if (this.mode === 2 && tab !== 2) {
      if (this.recorder.phase() === 'requesting') this.recorder.cancel();
      else this.recorder.stop();
    }
    this.mode = tab;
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
