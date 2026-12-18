import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Assignment } from '../../../core/domain/cloud';
import { catalog } from '../../books/domain/book';

@Component({
  selector: 'kb-assignment-links',
  imports: [RouterLink],
  template: `
    @let a = assignment();
    <div class="bar wrap">
      <a
        [routerLink]="['/lesson', a.lesson]"
        [queryParams]="{ group: a.group === 'local' ? null : a.group }"
        class="link"
        >Открыть урок →</a
      >
      @if (files()) {
        <a
          class="link"
          [routerLink]="['/lesson', a.lesson]"
          [queryParams]="{ group: a.group, materials: 1 }"
        >
          <i aria-hidden="true" class="pi pi-paperclip"></i> Материалы урока · {{ files() }}
        </a>
      }
    </div>
  `,
})
export class AssignmentLinks {
  readonly assignment = input.required<Assignment>();
  readonly files = input<number>();
}

export const directionNames = {
  both: 'В обе стороны',
  k: 'Калмыцкий → русский',
  r: 'Русский → калмыцкий',
};

@Component({
  selector: 'kb-assignment-info',
  imports: [AssignmentLinks],
  host: { class: 'stack' },
  template: `
    @let a = assignment();
    <kb-assignment-links [assignment]="a" [files]="files()" />
    @if (a.words.length) {
      <p>{{ directionNames[a.direction] }} · {{ words() }}</p>
    } @else if (!a.tasks.length) {
      <small>Без содержимого</small>
    }
  `,
})
export class AssignmentInfo {
  readonly directionNames = directionNames;
  readonly assignment = input.required<Assignment>();
  readonly files = input<number>();
  readonly words = computed(() => {
    const ids = new Set(this.assignment().words);
    return catalog
      .filter((w) => ids.has(w.id))
      .map((w) => w.word || '№' + w.number)
      .join(', ');
  });
}
