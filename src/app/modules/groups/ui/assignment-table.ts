import {
  ChangeDetectorRef,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { CdkMenuModule } from '@angular/cdk/menu';
import type { ConnectedPosition } from '@angular/cdk/overlay';
import {
  columnFilteringFeature,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_equalsString,
  filterFn_includesString,
  injectTable,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_basic,
  tableFeatures,
} from '@tanstack/angular-table';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AssignmentLibrary } from '../../../core/application/assignment-library';
import { StudyService } from '../../../core/application/study.service';
import { Workspace } from '../../../core/application/workspace';
import { Assignment, Group, AssignmentAction } from '../../../core/domain/cloud';
import { groupJournal } from '../../../core/domain/journal';
import { deadlineDate, quantity } from '../../../core/ui/format';
import { lessonLabel, lessonNumbers, ready } from '../../../core/domain/assignments';
import { AssignmentPublisher } from './assignment-publisher';

const features = tableFeatures({
  rowSelectionFeature,
  rowSortingFeature,
  columnFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns: { includesString: filterFn_includesString, equalsString: filterFn_equalsString },
  sortFns: { basic: sortFn_basic },
});
const names = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });

const states = {
  assigned: { label: 'Назначено', icon: 'pi-send' },
  working: { label: 'В работе', icon: 'pi-clock' },
  done: { label: 'Все выполнили', icon: 'pi-check-circle' },
  late: { label: 'Срок прошёл', icon: 'pi-exclamation-circle' },
  empty: { label: 'Без содержимого', icon: 'pi-inbox' },
};

type WorkRow = { a: Assignment; done: number; state: keyof typeof states };

@Component({
  selector: 'kb-assignment-table',
  imports: [FormsModule, DatePipe, AssignmentPublisher, CdkMenuModule],
  templateUrl: './assignment-table.html',
  styleUrls: [
    './assignment-dialog.scss',
    './assignment-table.scss',
    './assignment-tools.scss',
    './assignment-cards.scss',
  ],
  host: { class: 'stack' },
})
export class AssignmentTable {
  private readonly changeDetector = inject(ChangeDetectorRef);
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
  readonly states = states;
  readonly quantity = quantity;
  readonly menuPositions: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
  ];
  readonly headings = [
    { key: 'title', label: 'Задание' },
    { key: 'deadline', label: 'Срок' },
    { key: 'done', label: 'Выполнили' },
    { key: 'status', label: 'Статус' },
  ];
  readonly rows = computed<WorkRow[]>(() => {
    if (this.drafts()) return this.library.drafts().map((a) => ({ a, done: 0, state: 'assigned' }));
    const g = this.group();
    if (!g) return [];
    const j = groupJournal(g, this.study.classroom(), this.study.now());
    return (this.archive() ? j.archive : j.current)
      .map<WorkRow>((c) => {
        const state = c.empty
          ? 'empty'
          : c.results.some((r) => r.status === 'Просрочено')
            ? 'late'
            : c.done && c.done === g.members.length
              ? 'done'
              : c.results.some((r) => r.status === 'В процессе' || r.status === 'Выполнено')
                ? 'working'
                : 'assigned';
        return { a: c.a, done: c.done, state };
      })
      .sort((a, b) =>
        this.archive() ? 0 : Number(a.state === 'late') - Number(b.state === 'late'),
      );
  });
  readonly filters = computed(() =>
    Object.values(states).filter((s) => this.rows().some((r) => states[r.state] === s)),
  );
  readonly table = injectTable(() => ({
    key: 'teacher-assignments',
    features,
    data: this.rows(),
    getRowId: ({ a }) => a.id,
    enableMultiSort: false,
    sortDescFirst: false,
    columns: [
      {
        id: 'title',
        accessorFn: ({ a }) => a.title,
        sortFn: (left, right) => names.compare(left.original.a.title, right.original.a.title),
      },
      { id: 'deadline', accessorFn: ({ a }) => a.deadline, sortFn: 'basic' },
      { accessorKey: 'done', sortFn: 'basic' },
      {
        id: 'status',
        accessorFn: ({ state }) => states[state].label,
        filterFn: 'equalsString',
        sortFn: 'basic',
      },
      {
        id: 'search',
        accessorFn: ({ a }) =>
          [a.title, lessonLabel(a), ...lessonNumbers(a).map((n) => 'Урок ' + n)].join(' '),
        filterFn: 'includesString',
      },
    ],
  }));
  readonly visible = computed(() => this.table.getRowModel().rows);
  readonly selected = computed(() =>
    this.table.getSelectedRowModel().rows.map((row) => row.original.a),
  );
  readonly checked = computed(() => this.table.getFilteredSelectedRowModel().rows.length);
  readonly status = computed(() => String(this.table.getColumn('status')?.getFilterValue() ?? ''));
  readonly query = signal('');
  toggleVisible() {
    this.table.toggleAllRowsSelected(this.checked() !== this.visible().length);
    // Синхронизируем флажок до смены фильтра, даже если оба события попали в один кадр.
    this.changeDetector.detectChanges();
  }
  search(value: string) {
    this.query.set(value);
    this.table.getColumn('search')?.setFilterValue(value.trim());
  }
  filter(value: string) {
    this.table.getColumn('status')?.setFilterValue(value);
  }
  sort(key: string) {
    this.table.getColumn(key)?.toggleSorting();
  }
  direction(key: string) {
    return this.table.getColumn(key)?.getIsSorted();
  }
  date(a: Assignment) {
    return deadlineDate(a.deadline, this.study.now());
  }
  readonly otherGroup = (g: Group) => g.id !== this.group()?.id;
  readonly manageable = computed(
    () => !!this.group() && !this.group()?.archivedAt && this.workspace.teacher() && !this.drafts(),
  );
  readonly busy = signal(false);
  readonly action = signal<AssignmentAction>('delete');
  items: Assignment[] = [];
  deadline = '';
  readonly today = new Date().toLocaleDateString('sv-SE');
  readonly labels = {
    archive: 'В архив',
    delete: 'Удалить',
    restore: 'Восстановить',
    reopen: 'Вернуть в работу',
    edit: 'Изменить срок',
  };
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
        this.table.resetRowSelection();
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
