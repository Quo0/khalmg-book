import { Component, ElementRef, input, model, viewChild } from '@angular/core';
import { lessons } from '../../books/domain/book';

@Component({
  selector: 'kb-lesson-picker',
  template: `
    <div class="bar">
      <b id="lessons-title"
        >Уроки
        <span aria-live="polite">· {{ selected().length }} из {{ lessons().length }}</span></b
      >
      @if (selected().length > 1) {
        <button class="link" (click)="selected.set([])">Снять все</button>
      } @else {
        <button class="link" (click)="selectAll()">Выбрать все</button>
      }
    </div>
    <div class="checklist" role="group" aria-labelledby="lessons-title" #list>
      @for (lesson of lessons(); track lesson.id) {
        <label>
          <input
            type="checkbox"
            [checked]="selected().includes(lesson.lesson!)"
            (change)="toggle(lesson.lesson!)"
          />
          <span
            ><b>Урок {{ lesson.lesson }}</b> · {{ lesson.title }}</span
          >
        </label>
      }
    </div>
    @if (!selected().length) {
      <small role="status">Отметьте хотя бы один урок.</small>
    }
  `,
  styleUrl: './lesson-picker.scss',
})
export class LessonPicker {
  readonly lessons = input(lessons);
  readonly selected = model.required<number[]>();
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');

  revealSelection() {
    const list = this.list().nativeElement;
    const row = list.querySelector('input:checked')?.closest('label');
    list.scrollTop = row ? row.offsetTop - (list.clientHeight - row.offsetHeight) / 2 : 0;
  }

  selectAll() {
    this.selected.set(this.lessons().map((s) => s.lesson!));
  }

  toggle(id: number) {
    this.selected.update((ids) =>
      ids.includes(id) ? ids.filter((n) => n !== id) : [...ids, id].sort((a, b) => a - b),
    );
  }
}
