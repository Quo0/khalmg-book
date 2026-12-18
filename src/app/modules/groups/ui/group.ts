import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ClassroomService } from '../../../core/application/classroom.service';
import { Invitations } from './invitations';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from '../../../core/application/study.service';
import { FileStorage, Assignment, Material, taskKey, canTeach } from '../../../core/domain/cloud';
import { lessons, catalog } from '../../books/domain/book';
import { Direction } from '../../training/domain/study';
import { MaterialList } from '../../materials/ui/material-list';
import { MaterialComposer } from '../../materials/ui/material-composer';
import { QuestionList } from '../../questions/ui/question-list';
@Component({
  imports: [
    RouterLink,
    FormsModule,
    Invitations,
    DatePipe,
    MaterialComposer,
    MaterialList,
    QuestionList,
  ],
  template: `
    <div class="heading">
      <h1>Моя группа</h1>
      @if (!user.local) {
        <button class="outline" (click)="reload()">Обновить</button>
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
        @if (classroom.canTeach()) {
          <div class="tabs">
            <button [class.active]="mode() === 'teach'" (click)="mode.set('teach')">
              Преподаю
            </button>
            <button [class.active]="mode() === 'learn'" (click)="mode.set('learn')">Учусь</button>
            @if (user.admin) {
              <button [class.active]="mode() === 'all'" (click)="mode.set('all')">
                Все группы
              </button>
              <a routerLink="/admin" class="link">Управление →</a>
            }
          </div>
          @if (mode() !== 'learn') {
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
        }
        @if (groups().length) {
          <select
            [ngModel]="current()?.id"
            (ngModelChange)="selected.set($event)"
            aria-label="Группа"
          >
            @for (g of groups(); track g.id) {
              <option [value]="g.id">{{ g.title }}</option>
            }
          </select>
        }
        @if (current(); as g) {
          <div class="bar wrap">
            <small>Преподаватель · {{ g.teacherName || '—' }}</small>
            <a class="link" routerLink="/materials" [queryParams]="{ group: g.id }"
              ><i aria-hidden="true" class="pi pi-paperclip"></i> Все материалы ·
              {{ materials().length }} →</a
            >
          </div>
          @if (user.admin && !student() && g.teacher !== user.id) {
            <button class="outline" (click)="enrol(g.id)">Записаться учеником</button>
          }
          @if (teacher()) {
            <details>
              <summary>Приглашения</summary>
              @for (single of [g]; track single.id) {
                <kb-invitations [group]="single.id" />
              }
            </details>
          }
        } @else {
          <p>
            {{
              mode() === 'learn'
                ? 'У вас пока нет групп. Откройте ссылку от преподавателя.'
                : 'Создайте первую группу, чтобы пригласить учеников.'
            }}
          </p>
        }
      </section>
    }
    @if (teacher() && current(); as g) {
      @if (g.teacher === user.id && mode() === 'teach') {
        <kb-question-list [group]="g.id" />
      }
      <section class="box stack">
        <h2>Ученики · {{ g.members.length }}</h2>
        @for (m of g.members; track m.id) {
          <details>
            <summary>{{ m.name }} · Выполнено {{ completed(m.id) }} из {{ work().length }}</summary>
            <div class="stack">
              @if (m.invitedBy) {
                <small
                  >Пригласил(а) {{ m.invitedBy.name }} ·
                  {{ m.joinedAt | date: 'dd.MM.yyyy' }}</small
                >
              }
              @for (r of classroom.results(g, m.id); track r.a.id) {
                <div>
                  <div class="bar wrap">
                    <b>{{ r.a.title }}</b><span [class.link]="r.status === 'Просрочено'">{{
                      r.status
                    }}</span>
                  </div>
                  <p>
                    {{ r.score?.count || 0 }} / {{ r.a.words.length }} слов ·
                    {{ r.score?.tasks?.length || 0 }} / {{ r.a.tasks.length }} пунктов
                  </p>
                  @for (t of r.a.tasks; track $index) {
                    <p>{{ r.score?.tasks?.includes($index) ? '✓' : '○' }} {{ t }}</p>
                  }
                  @if (r.score?.updatedAt) {
                    <small>Изменено {{ r.score?.updatedAt | date: 'dd.MM.yyyy HH:mm' }}</small>
                  }
                </div>
              }
              <button class="link" (click)="remove(g.id, m.id, m.name)">Исключить из группы</button>
            </div>
          </details>
        } @empty {
          <small>Здесь появятся результаты после вступления учеников.</small>
        }
      </section>
    }
    @if (user.admin) {
      <details class="box">
        <summary>Публикация книги</summary>
        <div class="stack">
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
    @if (teacher() && current(); as group) {
      @for (g of [group]; track g.id) {
        <kb-material-composer class="box" [group]="g" />
      }
    }
    @for (a of work(); track a.id) {
      <section class="box stack">
        <div class="bar">
          <small>Урок {{ a.lesson }}</small
          ><b>До {{ a.deadline.split('-').reverse().join('.') }}</b>
        </div>
        <h2>{{ a.title }}</h2>
        <div class="bar wrap">
          <a
            [routerLink]="['/lesson', a.lesson]"
            [queryParams]="{ group: user.local ? null : a.group }"
            class="link"
            >Открыть урок →</a
          >
          @if (!user.local && folders().get(a.lesson); as files) {
            <a
              class="link"
              [routerLink]="['/lesson', a.lesson]"
              [queryParams]="{ group: a.group, materials: 1 }"
            >
              <i aria-hidden="true" class="pi pi-paperclip"></i> Материалы урока ·
              {{ files.length }}
            </a>
          }
        </div>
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
        @if (user.local || (student() && !teacher())) {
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
            <div class="bar wrap">
              <b>{{ m.name }}</b><span
                >{{ classroom.score(a, m.id)?.count || 0 }} / {{ a.words.length }} слов ·
                {{ classroom.score(a, m.id)?.tasks?.length || 0 }} /
                {{ a.tasks.length }} пунктов</span
              >
            </div>
          }
        }
        @if (user.local) {
          <button class="link" (click)="study.put('plan:' + a.id, '')">Убрать из плана</button>
        }
      </section>
    }
    @if (current(); as g) {
      @if (materials().length) {
        <div class="bar wrap">
          <h2>Материалы группы</h2>
          <a class="link" routerLink="/materials" [queryParams]="{ group: g.id }"
            >Поиск и фильтры →</a
          >
        </div>
        @for (l of lessons; track l.id) {
          @if (folders().get(l.lesson!); as files) {
            <section class="box stack">
              <button
                class="bar"
                (click)="toggle(l.lesson!)"
                [attr.aria-expanded]="shown(l.lesson!)"
              >
                <span class="tile mint">{{ l.lesson }}</span>
                <b class="grow left">{{ l.title }}</b><small>{{ files.length }}</small>
                <i
                  aria-hidden="true"
                  [class]="shown(l.lesson!) ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"
                ></i>
              </button>
              @if (shown(l.lesson!)) {
                <kb-material-list [items]="files" />
                <a class="link" [routerLink]="['/lesson', l.lesson]" [queryParams]="{ group: g.id }"
                  >К уроку {{ l.lesson }} →</a
                >
              }
            </section>
          }
        }
      }
    }
  `,
})
export class GroupPage {
  study = inject(StudyService);
  private store = inject(FileStorage);
  user = this.study.user()!;
  classroom = inject(ClassroomService);
  params = inject(ActivatedRoute).snapshot.queryParams;
  mode = signal<'learn' | 'teach' | 'all'>(
    !this.classroom.canTeach() || this.params['learn']
      ? 'learn'
      : this.params['group'] && this.user.admin && !this.params['teach']
        ? 'all'
        : 'teach',
  );
  groups = computed(() =>
    this.classroom
      .groups()
      .filter(
        (g) =>
          this.mode() === 'all' ||
          (this.mode() === 'teach'
            ? g.teacher === this.user.id
            : g.members.some((m) => m.id === this.user.id)),
      ),
  );
  constructor() {
    void this.study.run(() => this.classroom.refresh());
  }
  reload() {
    void this.study.run(async () => {
      await this.study.sync();
      await this.classroom.refresh();
    });
  }
  completed(student: string) {
    return this.classroom.results(this.current()!, student).filter((r) => r.status === 'Выполнено')
      .length;
  }
  remove(group: string, id: string, name: string) {
    if (confirm('Исключить ' + name + ' из группы? Личный прогресс сохранится.'))
      void this.study.run(() => this.classroom.change({ action: 'remove', group, id }));
  }
  enrol(group: string) {
    void this.study.run(async () => {
      await this.classroom.change({ action: 'enrol', group });
      this.mode.set('learn');
      this.selected.set(group);
    });
  }
  selected = signal<string>(this.params['group'] || this.groups()[0]?.id || '');
  current = computed(() => this.groups().find((g) => g.id === this.selected()) ?? this.groups()[0]);
  teacher = computed(() => {
    const group = this.current();
    return !!group && this.mode() !== 'learn' && canTeach(this.study.user(), group);
  });
  student = computed(() => this.current()?.members.some((m) => m.id === this.user.id));
  work = computed(() =>
    this.user.local
      ? this.study.myWork()
      : this.study.classroom().work.filter((a) => a.group === this.current()?.id),
  );
  title = '';
  lesson = 1;
  lessons = lessons;
  choices = new Set<string>();
  direction: Direction = 'k';
  tasks = '';
  deadline = '';
  taskTitle = '';
  readonly materials = computed(() =>
    this.study.classroom().materials.filter((m) => m.group === this.current()?.id),
  );
  readonly folders = computed(() => {
    const folders = new Map<number, Material[]>();
    for (const m of this.materials()) {
      if (!folders.has(m.lesson)) folders.set(m.lesson, []);
      folders.get(m.lesson)!.push(m);
    }
    return folders;
  });
  private readonly expanded = signal<Record<string, boolean>>({});
  shown(number: number) {
    return (
      this.expanded()[this.current()?.id + ':' + number] ??
      number === Math.min(...this.folders().keys())
    );
  }
  toggle(number: number) {
    const key = this.current()?.id + ':' + number;
    this.expanded.update((values) => ({ ...values, [key]: !this.shown(number) }));
  }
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
  create() {
    this.run(async () => {
      this.selected.set(await this.study.groups.create(this.title));
      this.title = '';
      this.mode.set('teach');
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
}
