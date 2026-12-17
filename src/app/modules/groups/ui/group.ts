import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from '../../../core/application/study.service';
import { FileStorage, Assignment, Material, taskKey } from '../../../core/domain/cloud';
import { lessons, catalog } from '../../books/domain/book';
import { Direction } from '../../training/domain/study';
import { Player } from '../../materials/application/player';
@Component({
  imports: [RouterLink, FormsModule],
  template: `
    <div class="heading">
      <h1>Моя группа</h1>
      @if (!user.local) {
        <button class="outline" (click)="study.sync()">Обновить</button>
      }
    </div>
    @if (user.local) {
      <section class="box stack">
        <h2>Личный план</h2>
        <p>
          Выберите слова и упражнения для себя. Общие задания, приглашения и сводки появятся после
          подключения Firebase.
        </p>
      </section>
    } @else {
      <section class="box stack">
        <div class="bar wrap">
          <input class="grow" placeholder="Код приглашения" [(ngModel)]="token" /><button
            class="outline"
            [disabled]="!token"
            (click)="join()"
          >
            Вступить
          </button>
        </div>
        @if (user.teacher || user.admin) {
          <div class="bar wrap">
            <input class="grow" placeholder="Название группы" [(ngModel)]="title" /><button
              class="primary"
              [disabled]="!title.trim()"
              (click)="create()"
            >
              Создать группу
            </button>
          </div>
        }
        @if (groups().length) {
          <select [(ngModel)]="selected" aria-label="Группа">
            @for (g of groups(); track g.id) {
              <option [value]="g.id">{{ g.title }}</option>
            }
          </select>
        }
        @if (teacher()) {
          <button class="link" (click)="invite()">Создать приглашение на 24 часа</button>
          @if (invitation(); as url) {
            <input [value]="url" readonly (focus)="$any($event.target).select()" />
          }
        }
      </section>
    }
    @if (user.admin) {
      <details class="box">
        <summary>Участники и публикация книги</summary>
        <div class="stack">
          <input placeholder="Имя" [(ngModel)]="name" /><input
            type="email"
            placeholder="Электронная почта"
            [(ngModel)]="email"
          />
          <label><input type="checkbox" [(ngModel)]="inGroup" /> Добавить в выбранную группу</label>
          <label><input type="checkbox" [(ngModel)]="isTeacher" /> Назначить преподавателем</label>
          <button class="outline" (click)="member()">Создать или добавить</button>
          <small>Новый участник устанавливает пароль через форму входа.</small>
          <label class="outline"
            >Загрузить ПККЯ в библиотеку<input
              type="file"
              hidden
              accept="application/pdf"
              (change)="book($event)"
          /></label>
        </div>
      </details>
    }
    @if (teacher() || user.local) {
      <details class="box" [open]="user.local">
        <summary>{{ user.local ? 'Составить личный план' : 'Новое задание' }}</summary>
        <div class="stack">
          <input placeholder="Название задания" [(ngModel)]="taskTitle" />
          <label>Срок<input type="date" [(ngModel)]="deadline" /></label>
          <select [(ngModel)]="lesson" (ngModelChange)="choices.clear()" aria-label="Урок">
            @for (l of lessons; track l.id) {
              <option [ngValue]="l.lesson">Урок {{ l.lesson }} · {{ l.title }}</option>
            }
          </select>
          <a class="link" [routerLink]="['/read', lessons[lesson - 1].vocab]"
            >Список слов в учебнике ↗</a
          >
          <div class="bar">
            <span>Слов выбрано · {{ choices.size }}</span
            ><button class="link" (click)="all()">Все / снять</button>
          </div>
          <div class="letters wrap">
            @for (w of words(); track w.id) {
              <button [class.active]="choices.has(w.id)" (click)="pick(w.id)">
                {{ w.word || '№ ' + w.number }}
              </button>
            }
          </div>
          <select [(ngModel)]="direction" aria-label="Направление">
            <option value="k">Калмыцкий → русский</option>
            <option value="r">Русский → калмыцкий</option>
            <option value="both">В обе стороны</option>
          </select>
          <textarea
            placeholder="Каждый пункт с новой строки, например стр. 27 · упражнение I"
            [(ngModel)]="tasks"
          ></textarea>
          <button
            [disabled]="!taskTitle.trim() || (!choices.size && !tasks.trim()) || !deadline"
            class="primary"
            (click)="publish()"
          >
            Сохранить задание
          </button>
        </div>
      </details>
    }
    @if (teacher()) {
      <details class="box">
        <summary>Добавить материал</summary>
        <div class="stack">
          <input placeholder="Название" [(ngModel)]="material" /><label
            >Номер урока<input type="number" min="1" max="25" [(ngModel)]="materialLesson"
          /></label>
          <input placeholder="https://…" [(ngModel)]="link" />
          <input
            type="file"
            accept="image/png,image/webp,image/jpeg,audio/*,application/pdf"
            (change)="file = $any($event.target).files[0]"
          />
          <button
            class="primary"
            [disabled]="!material.trim() || (!link && !file)"
            (click)="attach()"
          >
            Опубликовать
          </button>
        </div>
      </details>
    }
    @for (a of work(); track a.id) {
      <section class="box stack">
        <div class="bar">
          <small>Урок {{ a.lesson }}</small
          ><b>До {{ a.deadline.split('-').reverse().join('.') }}</b>
        </div>
        <h2>{{ a.title }}</h2>
        <a [routerLink]="['/lesson', a.lesson]" class="link">Открыть урок →</a>
        <p>
          {{
            a.direction === 'both'
              ? 'В обе стороны'
              : a.direction === 'k'
                ? 'Калмыцкий → русский'
                : 'Русский → калмыцкий'
          }}
          · {{ describe(a) }}
        </p>
        @if (user.local || student()) {
          @if (a.words.length) {
            <b>Вспомнили {{ study.progress(a).count }} из {{ a.words.length }}</b>
            <progress [max]="a.words.length" [value]="study.progress(a).count"></progress>
            <a
              class="action"
              routerLink="/train"
              [queryParams]="{ assignment: a.id, group: a.group }"
              >Учить выбранные слова →</a
            >
          }
          @for (t of a.tasks; track $index; let i = $index) {
            <label
              ><input
                type="checkbox"
                [checked]="study.progress(a).tasks.includes(i)"
                (change)="check(a, i)"
              />
              {{ t }}</label
            >
          }
        }
        @if (teacher()) {
          @for (m of current()?.members; track m.id) {
            <div class="row">
              <b>{{ m.name }}</b><span
                >{{ score(a, m.id)?.count || 0 }} / {{ a.words.length }} слов ·
                {{ score(a, m.id)?.tasks?.length || 0 }} / {{ a.tasks.length }} пунктов</span
              >
            </div>
          }
        }
        @if (user.local) {
          <button class="link" (click)="study.put('plan:' + a.id, '')">Убрать из плана</button>
        }
      </section>
    }
    @for (m of study.classroom().materials; track m.group + ':' + m.id) {
      @if (m.group === current()?.id) {
        <div class="box bar">
          <b>Урок {{ m.lesson }} · {{ m.title }}</b>
          @if (m.path) {
            <button class="link" (click)="open(m)">
              {{ m.mime.startsWith('audio/') ? 'Слушать' : 'Скачать' }}
            </button>
          } @else {
            <a class="link" [href]="m.url" target="_blank" rel="noopener noreferrer">Открыть ↗</a>
          }
        </div>
      }
    }
  `,
})
export class GroupPage {
  study = inject(StudyService);
  private store = inject(FileStorage);
  private player = inject(Player);
  user = this.study.user()!;
  groups = computed(() => this.study.classroom().groups);
  selected = signal(this.groups()[0]?.id || '');
  current = computed(() => this.groups().find((g) => g.id === this.selected()) ?? this.groups()[0]);
  teacher = computed(() => this.current()?.teacher === this.user.id);
  student = computed(() => this.current()?.members.some((m) => m.id === this.user.id));
  work = computed(() =>
    this.user.local
      ? this.study.myWork()
      : this.study.classroom().work.filter((a) => a.group === this.current()?.id),
  );
  title = '';
  token: string = inject(ActivatedRoute).snapshot.queryParams['invite'] ?? '';
  private invitations = signal(new Map<string, string>());
  invitation = computed(() => this.invitations().get(this.current()?.id ?? ''));
  name = '';
  email = '';
  isTeacher = false;
  inGroup = false;
  lesson = 1;
  lessons = lessons;
  choices = new Set<string>();
  direction: Direction = 'k';
  tasks = '';
  deadline = '';
  taskTitle = '';
  material = '';
  link = '';
  file?: File;
  materialLesson = 1;
  words() {
    return catalog.filter((w) => w.lesson === this.lesson);
  }
  describe(a: Assignment) {
    return catalog
      .filter((w) => a.words.includes(w.id))
      .map((w) => w.word || '№' + w.number)
      .join(', ');
  }
  pick(id: string) {
    if (this.choices.has(id)) this.choices.delete(id);
    else this.choices.add(id);
  }
  all() {
    this.choices = this.choices.size ? new Set() : new Set(this.words().map((w) => w.id));
  }
  run(fn: () => Promise<unknown>) {
    void this.study.run(async () => {
      await fn();
      await this.study.sync();
      this.study.flash('Сохранено');
    });
  }
  join() {
    this.run(() => this.study.groups.join(this.token.split('invite=').pop()!.trim()));
  }
  create() {
    this.run(() => this.study.groups.create(this.title));
  }
  member() {
    this.run(() =>
      this.study.auth.createMember(
        this.email,
        this.name,
        this.isTeacher,
        this.inGroup ? this.current()?.id || '' : '',
      ),
    );
  }
  invite() {
    const group = this.current()!.id;
    this.run(async () => {
      const token = await this.study.groups.invite(group);
      this.invitations.update((entries) =>
        new Map(entries).set(group, location.origin + '/group?invite=' + token),
      );
    });
  }
  book(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f)
      this.run(async () => {
        const digest = await crypto.subtle.digest('SHA-256', await f.arrayBuffer());
        if (
          Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('') !==
          '9826681d92ce6b4a2400c9628900b5835f4140a08a5626f68ae5d6de3bc28d67'
        )
          throw Error('Проверьте издание');
        await this.store.put('library/pkkya1.pdf', f);
      });
  }
  publish() {
    const a: Assignment = {
      id: crypto.randomUUID(),
      group: this.current()?.id ?? 'local',
      title: this.taskTitle,
      deadline: this.deadline,
      words: [...this.choices],
      direction: this.direction,
      tasks: this.tasks
        .split('\n')
        .map((t) => t.trim())
        .filter(Boolean),
      lesson: this.lesson,
    };
    this.run(async () => {
      if (this.user.local) await this.study.put('plan:' + a.id, JSON.stringify(a));
      else await this.study.groups.publish(a);
      this.choices.clear();
      this.taskTitle = this.tasks = '';
    });
  }
  check(a: Assignment, i: number) {
    void this.study.put(taskKey(a, i), this.study.progress(a).tasks.includes(i) ? '' : '1');
  }
  score(a: Assignment, student: string) {
    return this.study
      .classroom()
      .scores.find((s) => s.group === a.group && s.assignment === a.id && s.student === student);
  }
  attach() {
    const file = this.file,
      group = this.current()!.id,
      id = crypto.randomUUID();
    if (!file && !/^https:\/\//.test(this.link)) {
      this.study.flash('Нужна HTTPS-ссылка');
      return;
    }
    if (file && file.size >= 32 * 1024 * 1024) {
      this.study.flash('Выберите файл меньше 32 МБ');
      return;
    }
    this.run(() =>
      this.study.groups.attach(
        {
          group,
          id,
          title: this.material,
          url: file ? '' : this.link,
          path: file ? 'groups/' + group + '/' + id : '',
          mime: file?.type || '',
          lesson: this.materialLesson,
        },
        file,
      ),
    );
  }
  open(m: Material) {
    void this.study.run(() => this.player.material(m));
  }
}
