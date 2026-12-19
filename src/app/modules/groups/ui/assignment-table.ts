import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AssignmentLibrary } from '../../../core/application/assignment-library';
import { StudyService } from '../../../core/application/study.service';
import { Workspace } from '../../../core/application/workspace';
import { Assignment, Group, AssignmentAction } from '../../../core/domain/cloud';
import { groupJournal } from '../../../core/domain/journal';
import { lessonLabel, ready } from '../../../core/domain/assignments';
import { AssignmentPublisher } from './assignment-publisher';

@Component({
  selector: 'kb-assignment-table',
  imports: [FormsModule, DatePipe, AssignmentPublisher],
  templateUrl: './assignment-table.html',
  styleUrls: ['./assignment-dialog.scss', './assignment-table.scss'],
  host: { class: 'stack' },
})
export class AssignmentTable {
  readonly group = input<Group>();
  readonly drafts = input(false);
  readonly trash = input<Assignment[] | null>(null);
  readonly archive = input(false);
  readonly select = output<string>();
  readonly recall = output<Assignment>();
  readonly study = inject(StudyService);
  readonly workspace = inject(Workspace);
  readonly library = inject(AssignmentLibrary);
  readonly router = inject(Router);
  readonly lessonLabel = lessonLabel;
  readonly ready = ready;
  readonly query = signal('');
  readonly rows = computed(() => {
    const g = this.group();
    if (this.drafts())
      return this.library.drafts().map((a) => ({ a, done: 0, status: '', late: false }));
    if (!g) return [];
    const j = groupJournal(g, this.study.classroom(), this.study.now());
    return (this.archive() ? j.archive : j.current)
      .map((c) => {
        const late = c.results.some((r) => r.status === 'Просрочено');
        const status = c.empty
          ? 'Без содержимого'
          : late
            ? 'Срок прошёл'
            : c.done && c.done === g.members.length
              ? 'Все выполнили'
              : c.results.some((r) => r.status === 'В процессе' || r.status === 'Выполнено')
                ? 'В работе'
                : 'Назначено';
        return { a: c.a, done: c.done, status, late };
      })
      .sort((a, b) => (this.archive() ? 0 : Number(a.late) - Number(b.late)));
  });
  readonly filtered = computed(() =>
    this.rows().filter(({ a }) =>
      (a.title + ' ' + lessonLabel(a)).toLowerCase().includes(this.query().trim().toLowerCase()),
    ),
  );
  readonly otherGroup = (g: Group) => g.id !== this.group()?.id;
  readonly manageable = computed(
    () => !!this.group() && !this.group()?.archivedAt && this.workspace.teacher() && !this.drafts(),
  );
  readonly chosen = signal<string[]>([]);
  readonly selected = computed(() =>
    this.filtered()
      .map((r) => r.a)
      .filter((a) => this.chosen().includes(a.id)),
  );
  readonly busy = signal(false);
  readonly action = signal<AssignmentAction>('delete');
  items: Assignment[] = [];
  deadline = '';
  readonly today = new Date().toLocaleDateString('sv-SE');
  active?: Assignment;
  readonly labels = {
    archive: 'В архив',
    delete: 'Удалить',
    restore: 'Восстановить',
    reopen: 'Вернуть в работу',
    edit: 'Изменить срок',
  };
  all(event: Event) {
    this.chosen.set(
      (event.target as HTMLInputElement).checked ? this.filtered().map((r) => r.a.id) : [],
    );
  }
  toggle(a: Assignment) {
    this.chosen.update((ids) =>
      ids.includes(a.id) ? ids.filter((id) => id !== a.id) : [...ids, a.id],
    );
  }
  prepare(dialog: HTMLDialogElement, action: AssignmentAction, items: Assignment[]) {
    if (!this.manageable() || !items.length) return;
    this.items = items;
    this.action.set(action);
    this.deadline = action === 'reopen' ? '' : items[0].deadline;
    dialog.showModal();
  }
  get counts() {
    const g = this.group();
    if (!g) return { started: 0, done: 0 };
    const j = groupJournal(g, this.study.classroom(), this.study.now());
    const results = [...j.current, ...j.archive]
      .filter((c) => this.items.some((a) => a.id === c.a.id))
      .flatMap((c) => c.results);
    const total = (done: boolean) =>
      new Set(
        results
          .filter((r) =>
            done ? r.status === 'Выполнено' : r.score?.count || r.score?.tasks.length,
          )
          .map((r) => r.member.id),
      ).size;
    return { started: total(false), done: total(true) };
  }
  apply(dialog: HTMLDialogElement) {
    if (this.busy() || !this.manageable()) return;
    const action = this.action();
    const items = this.items.map((a) =>
      action === 'reopen' ? { ...a, deadline: this.deadline } : a,
    );
    this.busy.set(true);
    void this.study
      .run(async () => {
        await this.study.groups.changeAssignments(action, this.group()!.id, items);
        await this.study.sync();
        this.chosen.set([]);
        dialog.close();
        this.study.flash(
          action === 'delete' ? 'Задания перемещены в корзину' : 'Изменения сохранены',
        );
      })
      .finally(() => this.busy.set(false));
  }
  revise(a: Assignment, due = false) {
    void this.router.navigate(['/group'], {
      queryParams: { mode: 'teach', group: a.group, view: 'new', edit: a.id, due: due ? 1 : null },
    });
  }
  edit(a: Assignment) {
    void this.router.navigate(['/group'], {
      queryParams: { mode: 'teach', group: this.group()?.id, view: 'new', draft: a.id },
    });
  }
  copy(a: Assignment) {
    void this.study.run(async () => this.edit(await this.library.copy(a)));
  }
  restoreDraft(a: Assignment) {
    void this.study.run(() => this.library.restore(a));
  }
  remove(a: Assignment) {
    if (
      confirm(
        'Удалить черновик «' +
          (a.title || 'Без названия') +
          '»? Назначенные задания сохранятся. Восстановить черновик можно в течение 30 дней.',
      )
    )
      void this.study.run(() => this.library.remove(a));
  }
}
