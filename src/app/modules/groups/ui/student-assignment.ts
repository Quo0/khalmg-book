import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { Workspace } from '../../../core/application/workspace';
import { Assignment, taskKey } from '../../../core/domain/cloud';
import { workStatus } from '../../../core/domain/journal';
import { deadlineDate, quantity } from '../../../core/ui/format';
import { assignmentCredit } from '../../training/domain/study';
import { AssignmentLinks, directionNames } from './assignment-info';

@Component({
  imports: [RouterLink, AssignmentLinks],
  templateUrl: './student-assignment.html',
  styleUrl: './student-assignment.scss',
})
export class StudentAssignment {
  readonly study = inject(StudyService);
  private readonly workspace = inject(Workspace);
  private readonly router = inject(Router);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  readonly group = computed(() =>
    this.workspace.groups().find((g) => g.id === this.params().get('group')),
  );
  readonly assignment = computed(() =>
    this.study
      .myWork()
      .find((a) => a.group === this.params().get('group') && a.id === this.params().get('id')),
  );
  readonly files = computed(
    () =>
      this.workspace
        .materials()
        .filter(
          (m) => m.group === this.assignment()?.group && m.lesson === this.assignment()?.lesson,
        ).length,
  );
  readonly words = computed(() => {
    const a = this.assignment();
    if (!a) return [];
    const ids = new Set(a.words);
    return this.study
      .words()
      .filter((w) => ids.has(w.id))
      .map((w) => ({
        word: w.word || '№' + w.number,
        done: assignmentCredit(this.study.state(), a, w.id),
      }))
      .sort((left, right) => Number(left.done) - Number(right.done));
  });
  readonly directionNames = directionNames;
  readonly deadlineDate = deadlineDate;
  readonly quantity = quantity;
  readonly workStatus = workStatus;

  check(a: Assignment, i: number, checked: boolean) {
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
