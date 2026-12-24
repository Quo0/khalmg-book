import { sectionsOf, requiresSubmission, lessonLabel } from '../../../core/domain/assignments';
import { WrittenWork } from './written-work';
import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  inject,
  effect,
  untracked,
  input,
  output,
  linkedSignal,
} from '@angular/core';
import { previewCredit } from '../../review/ui/review-progress';
import { fromEvent, map } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { Workspace } from '../../../core/application/workspace';
import { Assignment, taskKey } from '../../../core/domain/cloud';
import { inArchive, workStatus } from '../../../core/domain/journal';
import { deadlineDate, quantity } from '../../../core/ui/format';
import { assignmentCredit } from '../../training/domain/study';
import { AssignmentLinks, directionNames } from './assignment-info';

@Component({
  selector: 'kb-student-assignment',
  imports: [RouterLink, AssignmentLinks, WrittenWork, NgTemplateOutlet],
  templateUrl: './student-assignment.html',
  styleUrl: './student-assignment.scss',
})
export class StudentAssignment {
  readonly preview = input<Assignment>();
  readonly canPractice = input(true);
  readonly answers = input(new Set<string>());
  readonly practice = output<void>();
  readonly reportTask = output<number>();
  private readonly checked = linkedSignal({
    source: computed(() => {
      const a = this.preview();
      return a && JSON.stringify([a.group, a.id, a.tasks]);
    }),
    computation: (): number[] => [],
  });
  score(a: Assignment) {
    return this.preview()
      ? {
          assignment: a.id,
          student: '',
          written: undefined,
          count: this.words().filter((w) => w.done).length,
          tasks: this.checked(),
        }
      : this.study.progress(a);
  }
  readonly sectionsOf = sectionsOf;
  readonly lessonLabel = lessonLabel;
  readonly study = inject(StudyService);
  private readonly workspace = inject(Workspace);
  private readonly router = inject(Router);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  readonly group = computed(() =>
    this.workspace.groups().find((g) => g.id === this.params().get('group')),
  );
  readonly assignment = computed(
    () =>
      this.preview() ??
      this.study
        .myWork()
        .find((a) => a.group === this.params().get('group') && a.id === this.params().get('id')),
  );
  readonly announcement = computed(() =>
    this.preview()
      ? undefined
      : this.workspace
          .notices()
          .find(
            (row) => row.a.id === this.assignment()?.id && row.a.group === this.assignment()?.group,
          ),
  );
  private readonly visible = toSignal(
    fromEvent(document, 'visibilitychange').pipe(map(() => !document.hidden)),
    { initialValue: !document.hidden },
  );
  constructor() {
    let reading = '';
    effect(() => {
      const row = this.announcement();
      if (!this.visible() || !row?.unread || reading === row.key) return;
      reading = row.key;
      untracked(
        () => void this.study.run(() => this.study.put(row.key, '1')).finally(() => (reading = '')),
      );
    });
  }
  readonly words = computed(() => {
    const a = this.assignment();
    if (!a) return [];
    const ids = new Set(a.words);
    return this.study
      .words()
      .filter((w) => ids.has(w.id))
      .map((w) => ({
        word: w.word || '№' + w.number,
        done: this.preview()
          ? previewCredit(this.answers(), w.id, a.direction)
          : assignmentCredit(this.study.state(), a, w.id),
      }))
      .sort((left, right) => Number(left.done) - Number(right.done));
  });
  readonly directionNames = directionNames;
  readonly deadlineDate = deadlineDate;
  readonly quantity = quantity;
  readonly inArchive = inArchive;
  readonly workStatus = workStatus;

  check(a: Assignment, i: number, checked: boolean) {
    if (requiresSubmission(a, i)) return;
    if (this.preview()) {
      this.checked.update((items) => (checked ? [...items, i] : items.filter((n) => n !== i)));
      return;
    }
    void this.study.run(() => this.study.put(taskKey(a, i), checked ? '1' : ''));
  }
  remove(a: Assignment) {
    if (!this.study.user()?.local) return;
    void this.study.run(async () => {
      await this.study.put('plan:' + a.id, '');
      await this.router.navigate(['/group'], { replaceUrl: true });
    });
  }
}
