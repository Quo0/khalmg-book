import { Component, computed, ElementRef, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catalog, lessons } from '../../books/domain/book';
import { Scan } from '../../books/ui/scan';

@Component({
  selector: 'kb-word-picker',
  imports: [FormsModule, Scan],
  template: `
    <dialog #dialog aria-labelledby="pick-title">
      <div class="stack">
        <header class="bar">
          <h2 id="pick-title">Слова из уроков</h2>
          <button class="icon" aria-label="Закрыть выбор слов" (click)="dialog.close()">
            <i class="pi pi-times"></i>
          </button>
        </header>
        <select
          aria-label="Урок для выбора слов"
          [ngModel]="lesson()"
          (ngModelChange)="lesson.set(+$event); list.scrollTop = 0"
        >
          @for (s of lessons; track s.id) {
            <option [value]="s.lesson">Урок {{ s.lesson }} · {{ s.title }}</option>
          }
        </select>
        <div class="bar">
          <label
            ><input
              type="checkbox"
              [checked]="all()"
              [indeterminate]="partial()"
              (change)="toggleLesson()"
            />
            Весь урок</label
          >
          <button class="link" (click)="clear()">Снять все отметки</button>
        </div>
        <div class="words" #list>
          @for (w of words(); track w.id) {
            <label>
              <input type="checkbox" [checked]="chosen().has(w.id)" (change)="toggle(w.id)" />
              @if (w.word) {
                <span
                  ><b>{{ w.word }}</b> · {{ w.ru }}</span
                >
              } @else {
                @defer (on viewport) {
                  <kb-scan [entry]="w" />
                } @placeholder {
                  <span>Слово № {{ w.number }}</span>
                }
              }
            </label>
          }
        </div>
        <footer class="bar">
          <span aria-live="polite">Выбрано · {{ chosen().size }}</span>
          <button class="primary" [disabled]="!chosen().size" (click)="save()">Готово</button>
        </footer>
      </div>
    </dialog>
  `,
  styles: `
    dialog {
      padding: 0;
      width: min(560px, 96vw);
      border: 1px solid var(--line);
      border-radius: 20px;
      background: var(--paper);
      color: var(--ink);
    }
    dialog::backdrop {
      background: #121d1bc2;
    }
    .stack {
      padding: 20px;
      height: min(78dvh, 740px);
    }
    h2 {
      font-size: 23px;
    }
    .words {
      overflow: auto;
      flex: 1;
      overscroll-behavior: contain;
      border-block: 1px solid var(--line);
    }
    label {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 44px;
      cursor: pointer;
    }
    input {
      flex: none;
    }
    .words label {
      padding: 10px 4px;
      line-height: 1.45;
    }
    .words label + label {
      border-top: 1px solid var(--line);
    }
    .words b {
      font:
        600 19px Georgia,
        serif;
    }
    .words label:has(input:checked) {
      background: var(--mint);
    }
    @media (max-width: 480px) {
      .stack {
        padding: 14px;
        gap: 10px;
      }
      label,
      .link {
        font-size: 14px;
      }
    }
  `,
})
export class WordPicker {
  readonly saved = output<string[]>();
  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  lessons = lessons;
  lesson = signal(1);
  chosen = signal(new Set<string>());
  words = computed(() => catalog.filter((w) => w.lesson === this.lesson()));
  all = computed(() => this.words().every((w) => this.chosen().has(w.id)));
  partial = computed(() => !this.all() && this.words().some((w) => this.chosen().has(w.id)));
  open(lesson: number, ids: string[]) {
    this.lesson.set(lesson);
    this.chosen.set(new Set(ids));
    this.dialog().nativeElement.showModal();
  }
  clear() {
    this.chosen.set(new Set());
  }
  toggle(id: string) {
    const ids = new Set(this.chosen());
    if (!ids.delete(id)) ids.add(id);
    this.chosen.set(ids);
  }
  toggleLesson() {
    const ids = new Set(this.chosen());
    for (const word of this.words()) {
      if (this.all()) ids.delete(word.id);
      else ids.add(word.id);
    }
    this.chosen.set(ids);
  }
  save() {
    this.saved.emit([...this.chosen()]);
    this.dialog().nativeElement.close();
  }
}
