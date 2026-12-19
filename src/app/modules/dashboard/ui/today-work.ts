import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { Workspace } from '../../../core/application/workspace';
import { deadlineDate } from '../../../core/ui/format';
import { UnfinishedWork } from './unfinished-work';
import { Group } from '../../../core/domain/cloud';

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
    if (!this.study.user()?.local)
      return this.workspace.studentPlans().filter((p) => !p.group.archivedAt);
    return this.study.myWork().length ? [{ group: null, ...this.workspace.localPlan() }] : [];
  });
  readonly completedGroups = computed(() =>
    this.workspace
      .archivedGroups()
      .filter((g) => this.study.fields()['hidden-group:' + g.id] !== String(g.archivedAt)),
  );
  hide(group: Group) {
    if (group.archivedAt)
      void this.study.run(() =>
        this.study.put('hidden-group:' + group.id, String(group.archivedAt)),
      );
  }
}
