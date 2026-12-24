import { Component, inject, input } from '@angular/core';
import { TeacherHelp } from '../application/teacher-help';
import { Workspace } from '../application/workspace';
import type { GuideTopic } from '../domain/teacher-guide';

@Component({
  selector: 'kb-help-link',
  template: `
    @if (workspace.teacher()) {
      <button
        #trigger
        type="button"
        class="link"
        aria-haspopup="dialog"
        (click)="help.open(topic(), trigger)"
      >
        <i class="pi pi-question-circle" aria-hidden="true"></i>{{ label() }}
      </button>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    button {
      display: inline-flex;
      gap: 7px;
      align-items: center;
      text-align: left;
      color: var(--green);
      min-height: 40px;
      overflow-wrap: anywhere;
    }
  `,
})
export class HelpLink {
  readonly topic = input<GuideTopic | null>(null);
  readonly label = input('Помощь преподавателю');
  readonly workspace = inject(Workspace);
  readonly help = inject(TeacherHelp);
}
