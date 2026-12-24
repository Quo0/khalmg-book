import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { fromEvent, map } from 'rxjs';
import { StudyService } from '../../../core/application/study.service';
import { ClassroomService } from '../../../core/application/classroom.service';
import { Group, Membership } from '../../../core/domain/cloud';
import { groupJournal } from '../../../core/domain/journal';
import { AssignmentTable } from './assignment-table';
import { AssignmentRecall } from './assignment-recall';
import { AssignmentLibrary } from '../../../core/application/assignment-library';
import { questionLabels, sectionsOf, lessonLabel } from '../../../core/domain/assignments';
import { WrittenWork } from './written-work';
import { AssignmentInfo } from './assignment-info';
import { TeacherReview } from './teacher-review';
import { JournalCell } from './journal-cell';
import { TourHint } from '../../../core/ui/tour-hint';

@Component({
  selector: 'kb-teacher-journal',
  imports: [
    AssignmentTable,
    AssignmentRecall,
    DatePipe,
    NgTemplateOutlet,
    AssignmentInfo,
    TeacherReview,
    JournalCell,
    TourHint,
    WrittenWork,
  ],
  templateUrl: './teacher-journal.html',
  styleUrl: './teacher-journal.scss',
  host: { class: 'stack' },
})
export class TeacherJournal {
  readonly lessonLabel = lessonLabel;
  readonly sectionsOf = sectionsOf;
  readonly labels = questionLabels;
  readonly library = inject(AssignmentLibrary);
  readonly drafts = computed(
    () => this.mode() === 'teach' && this.view() === 'assignments' && this.params().has('drafts'),
  );
  readonly trash = computed(
    () => this.mode() === 'teach' && this.view() === 'assignments' && this.params().has('trash'),
  );
  readonly deleted = computed(() =>
    (this.study.classroom().trash ?? []).filter(
      (a) => a.group === this.group().id && (a.deletedAt ?? 0) + 30 * 86400000 > this.study.now(),
    ),
  );
  readonly detail = computed(() => this.params().get('assignment') === this.selected()?.a.id);
  readonly group = input.required<Group>();
  readonly view = input.required<string>();
  readonly mode = input.required<string>();
  private readonly study = inject(StudyService);
  private readonly classroom = inject(ClassroomService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  private readonly narrow = matchMedia('(max-width: 760px)');
  readonly mobile = toSignal(
    fromEvent(this.narrow, 'change').pipe(map(() => this.narrow.matches)),
    { initialValue: this.narrow.matches },
  );
  readonly journal = computed(() =>
    groupJournal(this.group(), this.study.classroom(), this.study.now()),
  );
  readonly lateOnly = computed(() => this.params().get('late') === '1');
  readonly students = computed(() => {
    const data = this.journal();
    return this.lateOnly() ? data.rows.filter((row) => data.late.has(row.member.id)) : data.rows;
  });
  readonly member = computed(() =>
    this.journal().rows.find((row) => row.member.id === this.params().get('member')),
  );
  readonly result = computed(() =>
    this.member()?.results.find((r) => r.a.id === this.params().get('result')),
  );
  readonly archive = computed(() => {
    const p = this.params();
    return (
      p.get('archive') === '1' || this.journal().archive.some((c) => c.a.id === p.get('assignment'))
    );
  });
  readonly columns = computed(() =>
    this.archive() ? this.journal().archive : this.journal().current,
  );
  readonly selected = computed(
    () =>
      this.columns().find((c) => c.a.id === this.params().get('assignment')) ?? this.columns()[0],
  );
  readonly pageSize = computed(() => (this.mobile() ? 1 : 3));
  readonly start = computed(() => {
    const index = this.columns().indexOf(this.selected());
    return index < 0 ? 0 : index - (index % this.pageSize());
  });
  readonly visible = computed(() =>
    this.columns().slice(this.start(), this.start() + this.pageSize()),
  );
  readonly backLabel = computed(() =>
    this.view() === 'students'
      ? 'К ученикам'
      : this.view() === 'assignments'
        ? 'К заданиям'
        : 'К журналу',
  );

  change(params: Record<string, string | null>, keepScroll = false) {
    return this.router.navigate([], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      queryParams: { mode: this.mode(), group: this.group().id, ...params },
      scroll: keepScroll ? 'manual' : undefined,
    });
  }
  select(id: string) {
    return this.change({ assignment: id }, true);
  }
  details(member: Membership, result?: string) {
    return this.change({ member: member.id, result: result ?? null });
  }
  remove(member: Membership) {
    const group = this.group().id;
    if (confirm('Исключить ' + member.name + ' из группы? Личный прогресс сохранится.')) {
      void this.study.run(async () => {
        await this.classroom.change({ action: 'remove', group, id: member.id });
        if (this.group().id === group && this.params().get('member') === member.id)
          await this.change({ member: null, result: null });
      });
    }
  }
  initials(name: string) {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toUpperCase();
  }
}
