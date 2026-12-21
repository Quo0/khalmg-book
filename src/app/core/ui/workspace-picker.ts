import { Component, computed, inject, signal } from '@angular/core';
import { CardReviewsService } from '../application/card-reviews.service';
import { Router } from '@angular/router';
import { QuestionsService } from '../application/questions.service';
import { Workspace } from '../application/workspace';
import { homeUrl, Mode } from '../domain/workspace';

const labels = {
  student: { label: 'Ученик', icon: 'graduation-cap', hint: 'Занятия и личный прогресс' },
  teacher: { label: 'Преподаватель', icon: 'users', hint: 'Группы, задания и вопросы' },
  admin: { label: 'Администратор', icon: 'shield', hint: 'Пользователи и управление' },
};

@Component({
  selector: 'kb-workspace-picker',
  styleUrl: './workspace-picker.scss',
  template: `
    <button
      #trigger
      class="trigger"
      [class]="workspace.mode()"
      aria-haspopup="dialog"
      [attr.aria-expanded]="expanded()"
      [attr.aria-label]="'Сменить кабинет · ' + current().label"
      (click)="show(trigger, panel)"
    >
      <i aria-hidden="true" [class]="'pi pi-' + current().icon"></i>
      <span>{{ current().label }}</span>
      <i class="pi pi-chevron-down" aria-hidden="true"></i>
    </button>
    <dialog
      #panel
      aria-labelledby="workspace-title"
      (click)="panel.close()"
      (close)="expanded.set(panel.open)"
    >
      <div (click)="$event.stopPropagation()">
        <header class="bar">
          <h2 id="workspace-title">Режим работы</h2>
          <button class="icon" aria-label="Закрыть" (click)="panel.close()">
            <i class="pi pi-times" aria-hidden="true"></i>
          </button>
        </header>
        @for (mode of workspace.modes(); track mode) {
          @let selected = workspace.mode() === mode;
          <button
            class="option"
            [class]="mode"
            [attr.aria-pressed]="selected"
            (click)="choose(mode, panel)"
          >
            <i aria-hidden="true" [class]="'symbol pi pi-' + labels[mode].icon"></i>
            <span
              ><b>{{ labels[mode].label }}</b
              ><small>{{ labels[mode].hint }}</small></span
            >
            @if (selected) {
              <i class="pi pi-check" aria-hidden="true"></i>
            } @else if (questions.unread()[mode]; as count) {
              <b class="unread-count" [attr.aria-label]="'Непрочитанных диалогов ' + count">
                {{ count > 99 ? '99+' : count }}
              </b>
            }
          </button>
        }
        @if (workspace.teacher()) {
          <button class="review-link teacher" (click)="openReviews(panel)">
            <i class="symbol pi pi-flag" aria-hidden="true"></i>
            <span><b>Мои обращения</b><small>Замечания к учебнику и ответы</small></span>
            @if (reviews.count()) {
              <b class="unread-count">{{ reviews.count() }}</b>
            }
          </button>
        }
      </div>
    </dialog>
  `,
})
export class WorkspacePicker {
  readonly reviews = inject(CardReviewsService);
  openReviews(panel: HTMLDialogElement) {
    panel.close();
    void this.router.navigateByUrl('/card-reviews');
  }
  readonly workspace = inject(Workspace);
  readonly expanded = signal(false);
  readonly questions = inject(QuestionsService);
  readonly labels = labels;
  readonly current = computed(() => labels[this.workspace.mode()]);
  private readonly router = inject(Router);

  show(trigger: HTMLButtonElement, panel: HTMLDialogElement) {
    panel.style.setProperty(
      '--end',
      window.innerWidth - trigger.getBoundingClientRect().right + 'px',
    );
    panel.showModal();
    this.expanded.set(true);
    panel.querySelector<HTMLElement>('[aria-pressed=true]')?.focus();
  }
  choose(mode: Mode, panel: HTMLDialogElement) {
    panel.close();
    if (mode !== this.workspace.mode()) void this.router.navigateByUrl(homeUrl[mode]);
  }
}
