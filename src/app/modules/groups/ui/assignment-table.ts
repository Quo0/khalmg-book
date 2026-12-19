import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AssignmentLibrary } from '../../../core/application/assignment-library';
import { StudyService } from '../../../core/application/study.service';
import { Workspace } from '../../../core/application/workspace';
import { Assignment, Group } from '../../../core/domain/cloud';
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
  readonly archive = input(false);
  readonly select = output<string>();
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
  active?: Assignment;
  edit(a: Assignment) {
    void this.router.navigate(['/group'], {
      queryParams: { mode: 'teach', group: this.group()?.id, view: 'new', draft: a.id },
    });
  }
  copy(a: Assignment) {
    void this.study.run(async () => this.edit(await this.library.copy(a)));
  }
  remove(a: Assignment) {
    if (
      confirm(
        'Удалить черновик «' + (a.title || 'Без названия') + '»? Назначенные задания сохранятся.',
      )
    )
      void this.study.run(() => this.library.remove(a));
  }
}
