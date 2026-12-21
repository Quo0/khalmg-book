import { routeTabs } from '../../../core/ui/route-tabs';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { ClassroomService } from '../../../core/application/classroom.service';
import { FileStorage, Profile, Group } from '../../../core/domain/cloud';
import { reviewSection } from '../../../core/domain/card-reviews';
import { ReviewQueue } from '../../review/ui/review-queue';
import { CardReviewsService } from '../../../core/application/card-reviews.service';
import { Invitations } from './invitations';
@Component({
  imports: [FormsModule, RouterLink, DatePipe, Invitations, ReviewQueue],
  templateUrl: './admin.html',
  styles: [
    `
      :host {
        display: grid;
        min-width: 0;
        gap: 16px;
        overflow-wrap: anywhere;
      }
      @media (max-width: 520px) {
        .refresh span {
          display: none;
        }
        h1 {
          font-size: clamp(24px, 7vw, 30px);
        }
      }
      .stats {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr));
        gap: 10px;
      }
      .stat {
        padding: 18px;
        border-radius: var(--radius);
        background: var(--mint);
        color: var(--green);
        text-align: left;
      }
      .stat:last-child {
        grid-column: 1/-1;
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .stat b {
        display: block;
        font:
          bold 32px Georgia,
          serif;
      }
      .late {
        background: var(--soft);
        color: var(--accent);
      }
      .directory > details,
      article {
        border-bottom: 1px solid var(--line);
        padding-block: 14px;
      }
      .directory > details:last-child,
      article:last-child {
        border: 0;
      }
      summary small {
        display: block;
        font-weight: 400;
      }
      .filter {
        display: grid;
        gap: 8px;
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    `,
  ],
})
export class AdminPage implements OnInit {
  study = inject(StudyService);
  private store = inject(FileStorage);
  service = inject(ClassroomService);
  readonly reviews = inject(CardReviewsService);
  tabs = ['Обзор', 'Пользователи', 'Группы', 'Приглашения', 'Журнал', 'Обращения'];
  readonly sections = routeTabs(() => this.tabs);
  readonly tab = computed(() => this.tabs[this.sections.active()]);
  search = signal('');
  role = signal('');
  status = signal('');
  users = computed(() => this.service.directory().users);
  teachers = computed(() => this.users().filter((u) => u.teacher && !u.admin));
  people = computed(() =>
    this.users().filter(
      (u) =>
        (!this.role() || this.role() === this.label(u)) &&
        (!this.status() || this.status() === u.status) &&
        (u.name + ' ' + (u.email || '')).toLowerCase().includes(this.search().toLowerCase().trim()),
    ),
  );
  overdue = computed(() =>
    this.service
      .groups()
      .reduce(
        (n, g) =>
          n +
          g.members.reduce(
            (m, user) =>
              m + this.service.results(g, user.id).filter((r) => r.status === 'Просрочено').length,
            0,
          ),
        0,
      ),
  );
  stats = computed(
    () =>
      [
        ['Пользователи', this.users().length, 'Пользователи'],
        ['Преподаватели', this.teachers().length, 'Пользователи'],
        ['Группы', this.service.groups().length, 'Группы'],
        ['Приглашения', this.service.pending().length, 'Приглашения'],
        ['Просрочки', this.overdue(), 'Группы'],
        [
          'Открытые обращения',
          this.reviews.items().filter((t) => reviewSection(t.status) === 'open').length,
          'Обращения',
        ],
      ] as const,
  );
  loading = signal(false);
  ngOnInit() {
    if (this.study.user()?.admin) this.refresh();
  }
  book(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f)
      void this.study.run(async () => {
        const digest = await crypto.subtle.digest('SHA-256', await f.arrayBuffer());
        if (
          Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('') !==
          '9826681d92ce6b4a2400c9628900b5835f4140a08a5626f68ae5d6de3bc28d67'
        )
          throw Error('Проверьте издание');
        await this.store.put('library/pkkya1.pdf', f);
        this.study.flash('Учебник опубликован');
      });
  }
  refresh() {
    this.loading.set(true);
    void this.study.run(async () => {
      try {
        await Promise.all([this.study.sync(), this.service.refresh()]);
      } finally {
        this.loading.set(false);
      }
    });
  }
  open(label: string, tab: string) {
    this.search.set('');
    this.status.set('');
    this.role.set(label === 'Преподаватели' ? 'Преподаватель' : '');
    void this.sections.select(this.tabs.indexOf(tab));
  }
  label(u: Profile) {
    return u.admin ? 'Администратор' : u.teacher ? 'Преподаватель' : 'Ученик';
  }
  enrolled(g: Group, id: string) {
    return g.members.some((m) => m.id === id);
  }
  groupName(id: string) {
    return this.service.groups().find((g) => g.id === id)?.title;
  }
  block(u: Profile, blocked: boolean) {
    if (
      confirm(
        (blocked ? 'Заблокировать во всём приложении' : 'Разблокировать') + ' · ' + u.name + '?',
      )
    )
      void this.study.run(() => this.service.change({ action: 'block', blocked, id: u.id }));
  }
  transfer(group: string, id: string) {
    if (
      confirm(
        'Передать группу другому преподавателю? Его место ученика и открытые приглашения в группу будут сняты.',
      )
    )
      void this.study.run(() => this.service.change({ action: 'transfer', group, id }));
  }
}
