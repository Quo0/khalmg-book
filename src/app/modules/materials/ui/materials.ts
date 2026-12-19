import { Workspace } from '../../../core/application/workspace';
import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { canPublish } from '../../../core/domain/cloud';
import { lessons } from '../../books/domain/book';
import { materialKind, materialTypes } from '../domain/material';
import { MaterialComposer } from './material-composer';
import { MaterialList } from './material-list';

@Component({
  selector: 'kb-lesson-materials',
  imports: [FormsModule, MaterialComposer, MaterialList, RouterLink],
  template: `
    <section class="box stack">
      <button class="bar" (click)="expanded.set(!expanded())" [attr.aria-expanded]="expanded()">
        <span class="tile mint"><i aria-hidden="true" class="pi pi-paperclip"></i></span>
        <b class="grow left">Материалы урока · {{ items().length }}</b>
        <i aria-hidden="true" [class]="expanded() ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"></i>
      </button>
      @if (expanded()) {
        @if (groups().length > 1) {
          <select aria-label="Группа для урока" [(ngModel)]="selected">
            <option value="">Все группы</option>
            @for (g of groups(); track g.id) {
              <option [value]="g.id">{{ g.title }}</option>
            }
          </select>
        }
        @if (groups().length === 1 && !publisher()) {
          <small>Группа «{{ groups()[0].title }}»</small>
        }
        @if (publisher(); as group) {
          @for (g of [group]; track g.id) {
            <kb-material-composer [group]="g" [lesson]="lesson()" />
          }
        } @else if (!group() && canPublish()) {
          <small>Чтобы добавить материал, выберите группу, в которой преподаёте.</small>
        }
        @if (items().length) {
          <kb-material-list [items]="items()" [showSource]="!group()" />
        } @else {
          <small>Пока нет материалов к этому уроку.</small>
        }
        <div class="bar wrap">
          <a class="link" routerLink="/materials" [queryParams]="{ group: group()?.id }"
            >Все материалы →</a
          >
          <button class="link" (click)="study.sync()" [disabled]="study.syncing()">Обновить</button>
        </div>
      }
    </section>
  `,
})
export class LessonMaterials {
  readonly workspace = inject(Workspace);
  readonly study = inject(StudyService);
  readonly lesson = input.required<number>();
  private readonly params = inject(ActivatedRoute).snapshot.queryParams;
  readonly expanded = signal(this.params['materials'] === '1');
  readonly groups = this.workspace.groups;
  readonly selected = signal<string>(this.params['group'] || '');
  readonly group = computed(() =>
    this.groups().length === 1 && !this.selected()
      ? this.groups()[0]
      : this.groups().find((g) => g.id === this.selected()),
  );
  readonly publisher = computed(() => {
    const group = this.group();
    return this.workspace.teacher() && group && canPublish(this.study.user(), group)
      ? group
      : undefined;
  });
  readonly canPublish = computed(
    () => this.workspace.teacher() && this.groups().some((g) => canPublish(this.study.user(), g)),
  );
  readonly items = computed(() =>
    this.workspace
      .materials()
      .filter((m) => m.lesson === this.lesson() && (!this.group() || this.group()?.id === m.group)),
  );
}

@Component({
  imports: [FormsModule, MaterialList, RouterLink],
  template: `
    <div class="bar wrap">
      <a routerLink="/book" class="link">← Учебник</a>
      <a
        routerLink="/group"
        class="link"
        [queryParams]="{ group: group() || null, mode: workspace.groupMode() }"
        >{{
          workspace.student() ? (group() ? 'К группе' : workspace.studentGroupLabel()) : 'Группы'
        }}
        →</a
      >
    </div>
    <div class="heading">
      <h1>Все материалы</h1>
      <button
        class="icon"
        aria-label="Обновить"
        title="Обновить"
        (click)="study.sync()"
        [disabled]="study.syncing()"
      >
        <i class="pi pi-refresh" [class.pi-spin]="study.syncing()" aria-hidden="true"></i>
      </button>
    </div>
    <div class="box stack">
      <div class="filters">
        @if (workspace.groups().length > 1) {
          <select aria-label="Фильтр по группе" [(ngModel)]="group">
            <option value="">Все группы</option>
            @for (g of workspace.groups(); track g.id) {
              <option [value]="g.id">{{ g.title }}</option>
            }
          </select>
        } @else if (group() && group() !== workspace.groups()[0]?.id) {
          <button class="outline" (click)="clear()">Все группы</button>
        }
        <select aria-label="Фильтр по уроку" [(ngModel)]="lesson">
          <option [ngValue]="0">Все уроки</option>
          @for (l of lessons; track l.id) {
            <option [ngValue]="l.lesson">Урок {{ l.lesson }} · {{ l.title }}</option>
          }
        </select>
        <input
          type="search"
          aria-label="Поиск по названию"
          placeholder="Поиск по названию"
          [(ngModel)]="query"
        />
      </div>
      <div class="tabs">
        @for (t of types; track t.key) {
          <button
            [class.active]="kind() === t.key"
            [attr.aria-pressed]="kind() === t.key"
            (click)="kind.set(t.key)"
          >
            {{ t.label }}
          </button>
        }
      </div>
    </div>
    @if (items().length) {
      <kb-material-list [items]="items()" [showSource]="true" />
    } @else {
      <div class="box stack">
        @if (workspace.materials().length) {
          <h2>Ничего не найдено</h2>
          <button class="outline" (click)="clear()">Сбросить фильтры</button>
        } @else {
          <h2>Материалов пока нет</h2>
          <p>Здесь появятся фотографии, записи и ссылки, которые преподаватель добавит к урокам.</p>
        }
      </div>
    }
  `,
  styles: `
    @media (max-width: 640px) {
      .tabs {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      .tabs button {
        min-height: 44px;
      }
      h1 {
        font-size: clamp(28px, 8.5vw, 35px);
      }
    }
    .filters {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr));
      gap: 12px;
    }
  `,
})
export class MaterialsPage {
  readonly workspace = inject(Workspace);
  readonly study = inject(StudyService);
  readonly group = signal<string>(inject(ActivatedRoute).snapshot.queryParams['group'] || '');
  readonly lesson = signal(0);
  readonly query = signal('');
  readonly kind = signal('');
  readonly types = [
    { key: '', label: 'Все' },
    ...Object.entries(materialTypes).map(([key, t]) => ({ key, label: t.label })),
  ];
  readonly lessons = lessons;
  readonly items = computed(() => {
    const query = this.query().toLowerCase().trim();
    return this.workspace
      .materials()
      .filter(
        (m) =>
          (!this.group() || m.group === this.group()) &&
          (!this.lesson() || m.lesson === this.lesson()) &&
          (!this.kind() || materialKind(m) === this.kind()) &&
          (!query || m.title.toLowerCase().includes(query)),
      )
      .sort((a, b) => a.lesson - b.lesson || a.title.localeCompare(b.title, 'ru'));
  });
  clear() {
    this.group.set('');
    this.lesson.set(0);
    this.kind.set('');
    this.query.set('');
  }
}
