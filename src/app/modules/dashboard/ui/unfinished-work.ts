import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import type { StudentPlan } from '../../../core/domain/journal';
import { assignmentCount, quantity } from '../../../core/ui/format';

type Overdue = StudentPlan['overdue'][number];

function fractionDone({ a, score }: Overdue) {
  return (score.count + score.tasks.length) / (a.words.length + a.tasks.length);
}

@Component({
  selector: 'kb-unfinished-work',
  imports: [RouterLink],
  template: `
    @let count = rows().length;
    <button
      [attr.aria-label]="'Можно доделать ' + assignmentCount(count)"
      [attr.aria-expanded]="expanded()"
      (click)="toggle()"
    >
      <i class="pi pi-history" aria-hidden="true"></i>
      <span class="grow"
        >Можно доделать <span class="words">{{ assignmentCount(count) }}</span></span
      >
      <span class="count">{{ count }}</span>
      <i class="pi pi-chevron-down" aria-hidden="true"></i>
    </button>
    @if (expanded()) {
      @for (row of ordered(); track row.a.id) {
        <a [routerLink]="['/assignment', row.a.group, row.a.id]">
          <span class="grow">
            <b>{{ row.a.title }}</b>
            <small>{{ remaining(row) }}</small>
          </span>
          <i class="pi pi-chevron-right" aria-hidden="true"></i>
        </a>
      }
    }
  `,
  styles: `
    :host {
      grid-column: 1 / -1;
      container-type: inline-size;
      border-radius: 14px;
      background: color-mix(in srgb, var(--paper) 78%, var(--sand));
    }
    button,
    a {
      display: flex;
      align-items: center;
      gap: 10px;
      color: var(--ink);
      text-align: left;
      min-height: 44px;
      padding: 10px 14px;
    }
    button {
      width: 100%;
      font-size: 15px;
      font-weight: 600;
    }
    .pi {
      font-size: 12px;
      color: var(--dim);
    }
    .pi-history {
      font-size: 17px;
      color: var(--gold);
    }
    [aria-expanded='true'] .pi-chevron-down {
      transform: rotate(180deg);
    }
    a {
      border-top: 1px solid var(--line);
      color: var(--green);
    }
    a .grow {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 2px 12px;
    }
    a:hover b {
      text-decoration: underline;
    }
    .count {
      display: none;
    }
    @container (max-width: 320px) {
      .words {
        display: none;
      }
      .count {
        display: block;
        padding-inline: 6px;
        min-width: 22px;
        text-align: center;
        border-radius: 12px;
        background: var(--paper);
      }
    }
    @container (max-width: 275px) {
      button {
        font-size: 14px;
      }
      .pi-history {
        display: none;
      }
    }
  `,
})
export class UnfinishedWork {
  private readonly study = inject(StudyService);
  readonly rows = input.required<StudentPlan['overdue']>();
  readonly assignmentCount = assignmentCount;
  readonly ordered = computed(() =>
    [...this.rows()].sort((a, b) => fractionDone(b) - fractionDone(a)),
  );
  private readonly key = computed(
    () => 'kb-unfinished:' + this.study.user()?.id + ':' + this.rows()[0].a.group,
  );
  private readonly preference = linkedSignal(() => localStorage.getItem(this.key()));
  readonly expanded = computed(() => {
    const saved = this.preference();
    if (saved !== null) return saved === 'open';
    return this.rows().length <= 3 && fractionDone(this.ordered()[0]) > 0;
  });

  toggle() {
    const value = this.expanded() ? 'closed' : 'open';
    this.preference.set(value);
    localStorage.setItem(this.key(), value);
  }

  remaining({ a, score }: Overdue) {
    const words = a.words.length - score.count;
    const tasks = a.tasks.length - score.tasks.length;
    const items = quantity(tasks, 'пункт', 'пункта', 'пунктов');
    if (!words) return 'Отметить ' + items;
    return 'Осталось ' + quantity(words, 'слово', 'слова', 'слов') + (tasks ? ' и ' + items : '');
  }
}
