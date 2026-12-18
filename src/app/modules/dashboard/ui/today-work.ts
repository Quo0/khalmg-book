import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { Workspace } from '../../../core/application/workspace';
import { studentPlan } from '../../../core/domain/journal';
import { assignmentCount, deadlineDate } from '../../../core/ui/format';

@Component({
  selector: 'kb-today-work',
  imports: [RouterLink],
  templateUrl: './today-work.html',
  styleUrl: './today-work.scss',
})
export class TodayWork {
  readonly study = inject(StudyService);
  private readonly workspace = inject(Workspace);
  readonly assignmentCount = assignmentCount;
  readonly deadlineDate = deadlineDate;
  readonly plans = computed(() => {
    if (!this.study.user()?.local) return this.workspace.studentPlans();
    const work = this.study.myWork();
    return work.length
      ? [{ group: null, ...studentPlan(work, (a) => this.study.progress(a), this.study.now()) }]
      : [];
  });
}
