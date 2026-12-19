import { lessonLabel } from '../../../core/domain/assignments';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import type { StudentPlan } from '../../../core/domain/journal';
import { deadlineDate } from '../../../core/ui/format';

@Component({
  selector: 'kb-student-assignments',
  imports: [RouterLink],
  host: { class: 'stack' },
  template: `
    @if (!plan().current.length) {
      <p class="muted">
        {{
          plan().overdue.length
            ? 'Нет текущих заданий'
            : plan().done
              ? 'Всё выполнено'
              : 'Пока нет заданий'
        }}
      </p>
    }
    @for (section of sections(); track section.title) {
      @if (section.rows.length) {
        <details class="box list" [open]="section.open">
          <summary>{{ section.title }} · {{ section.rows.length }}</summary>
          @for (row of section.rows; track row.a.id) {
            @let a = row.a;
            <a class="row" [routerLink]="['/assignment', a.group, a.id]">
              <div class="grow">
                <small
                  >{{ lessonLabel(a) }} · Срок
                  <time [attr.datetime]="a.deadline">{{
                    deadlineDate(a.deadline, study.now())
                  }}</time></small
                >
                <h3>{{ a.title }}</h3>
                <div class="counts">
                  @if (a.words.length) {
                    <span>Слова {{ row.score.count }} из {{ a.words.length }}</span>
                  }
                  @if (a.tasks.length) {
                    <span>Пункты {{ row.score.tasks.length }} из {{ a.tasks.length }}</span>
                  }
                </div>
              </div>
              <i class="pi pi-chevron-right" aria-hidden="true"></i>
            </a>
          }
        </details>
      }
    }
  `,
  styles: `
    summary,
    .row {
      padding: 16px clamp(16px, 3vw, 24px);
      color: var(--green);
    }
    details[open] summary,
    .row small {
      margin: 0;
    }
    h3 {
      margin: 4px 0 7px;
      overflow-wrap: anywhere;
    }
    .counts {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
      color: var(--dim);
      font-size: 14px;
    }
  `,
})
export class StudentAssignments {
  readonly lessonLabel = lessonLabel;
  readonly study = inject(StudyService);
  readonly plan = input.required<StudentPlan>();
  readonly deadlineDate = deadlineDate;
  readonly sections = computed(() => [
    { title: 'Текущие задания', rows: this.plan().current, open: true },
    { title: 'Срок прошёл', rows: this.plan().overdue, open: false },
    { title: 'Выполненные', rows: this.plan().completed, open: false },
    { title: 'Архив', rows: this.plan().archive, open: false },
  ]);
}
