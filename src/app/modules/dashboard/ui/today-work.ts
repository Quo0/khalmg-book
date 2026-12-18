import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { Workspace } from '../../../core/application/workspace';
import { deadlineDate } from '../../../core/ui/format';
import { UnfinishedWork } from './unfinished-work';

@Component({
  selector: 'kb-today-work',
  imports: [RouterLink, UnfinishedWork],
  templateUrl: './today-work.html',
  styleUrl: './today-work.scss',
})
export class TodayWork {
  readonly study = inject(StudyService);
  private readonly workspace = inject(Workspace);
  readonly deadlineDate = deadlineDate;
  readonly plans = computed(() => {
    if (!this.study.user()?.local) return this.workspace.studentPlans();
    return this.study.myWork().length ? [{ group: null, ...this.workspace.localPlan() }] : [];
  });
}
