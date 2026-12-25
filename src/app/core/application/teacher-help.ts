import { inject, Injectable, linkedSignal, signal } from '@angular/core';
import type { GuideTopic } from '../domain/teacher-guide';
import { StudyService } from './study.service';
import { Workspace } from './workspace';

interface HelpRequest {
  topic: GuideTopic | null;
  trigger: HTMLElement;
}

@Injectable({ providedIn: 'root' })
export class TeacherHelp {
  private readonly workspace = inject(Workspace);
  private readonly study = inject(StudyService);
  // Сбросить и ссылку на прежний экран при выходе или смене кабинета.
  private readonly active = linkedSignal<string | undefined, HelpRequest | null>({
    source: () => (this.workspace.teacher() ? this.study.user()?.id : undefined),
    computation: () => null,
  });
  readonly request = this.active.asReadonly();
  readonly groupTopic = signal<GuideTopic | null>(null);

  open(topic: GuideTopic | null, trigger: HTMLElement) {
    if (this.workspace.teacher()) this.active.set({ topic, trigger });
  }

  close(restoreFocus = true) {
    const trigger = this.active()?.trigger;
    this.active.set(null);
    if (restoreFocus && trigger?.isConnected) trigger.focus({ preventScroll: true });
  }
}
