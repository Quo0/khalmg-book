import { Component, computed, input, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Assignment } from '../../../core/domain/cloud';
import { lessonNumbers } from '../../../core/domain/assignments';
import { StudyService } from '../../../core/application/study.service';
import { MaterialList } from '../../materials/ui/material-list';
import { catalog } from '../../books/domain/book';

@Component({
  selector: 'kb-assignment-links',
  imports: [RouterLink, MaterialList],
  template: `
    @let a = assignment();
    @for (lesson of lessonNumbers(a); track lesson) {
      <div class="bar wrap">
        <a
          [routerLink]="['/lesson', lesson]"
          [queryParams]="{ group: a.group === 'local' ? null : a.group }"
          class="link"
          >Открыть урок
          @if (lessonNumbers(a).length > 1) {
            {{ lesson }}
          }
          →</a
        >
        @if (fileCount(lesson)) {
          <a
            class="link"
            [routerLink]="['/lesson', lesson]"
            [queryParams]="{ group: a.group, materials: 1 }"
          >
            <i aria-hidden="true" class="pi pi-paperclip"></i> Материалы урока ·
            {{ fileCount(lesson) }}
          </a>
        }
      </div>
    }
    @if (attached().length) {
      <kb-material-list [items]="attached()" />
    }
  `,
})
export class AssignmentLinks {
  readonly lessonNumbers = lessonNumbers;
  private readonly materials = inject(StudyService).classroom;
  readonly attached = computed(() =>
    this.materials().materials.filter(
      (m) => m.group === this.assignment().group && this.assignment().materialIds?.includes(m.id),
    ),
  );
  fileCount(n: number) {
    return this.materials().materials.filter(
      (m) => m.group === this.assignment().group && m.lesson === n,
    ).length;
  }
  readonly assignment = input.required<Assignment>();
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
    <kb-assignment-links [assignment]="a" />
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
  readonly words = computed(() => {
    const ids = new Set(this.assignment().words);
    return catalog
      .filter((w) => ids.has(w.id))
      .map((w) => w.word || '№' + w.number)
      .join(', ');
  });
}
