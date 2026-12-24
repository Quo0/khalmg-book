import { Component, computed, inject, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ClassroomService } from '../../../core/application/classroom.service';
import { StudyService } from '../../../core/application/study.service';
import { Workspace } from '../../../core/application/workspace';
import { Group } from '../../../core/domain/cloud';
import { teacherGroups } from '../../../core/domain/journal';
import { QuestionsService } from '../../../core/application/questions.service';
import { quantity } from '../../../core/ui/format';

@Component({
  selector: 'kb-group-header',
  imports: [RouterLink, DatePipe],
  templateUrl: './group-header.html',
  styleUrl: './group-header.scss',
})
export class GroupHeader {
  readonly group = input.required<Group>();
  private readonly questions = inject(QuestionsService);
  readonly active = computed(() =>
    this.workspace.teacher()
      ? teacherGroups(this.workspace.activeGroups(), this.questions.threads())
      : [],
  );
  readonly compact = input(false);
  readonly inviting = input(false);
  readonly refresh = output<void>();
  readonly openView = output<string>();
  readonly switchGroup = output<string>();
  readonly workspace = inject(Workspace);
  readonly study = inject(StudyService);
  private readonly classroom = inject(ClassroomService);
  readonly saving = signal(false);
  readonly quantity = quantity;

  show(trigger: HTMLElement, panel: HTMLDialogElement, alignRight = false) {
    const rect = trigger.getBoundingClientRect();
    panel.style.setProperty('--top', rect.bottom + 8 + 'px');
    panel.style.setProperty('--left', (alignRight ? rect.right - 284 : rect.left) + 'px');
    panel.showModal();
  }
  changeArchive(archive: boolean) {
    const g = this.group();
    if (this.saving() || archive === !!g.archivedAt || !this.workspace.canLeaveGroup()) return;
    this.saving.set(true);
    void this.study.run(async () => {
      try {
        await this.classroom.change({ action: archive ? 'archive' : 'restore', group: g.id });
      } finally {
        this.saving.set(false);
      }
    });
  }
}
