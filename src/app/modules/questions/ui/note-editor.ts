import { watchDraft } from '../../../core/application/workspace';
import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StudyService, Note } from '../../../core/application/study.service';
import { QuestionsService } from '../../../core/application/questions.service';
import { targetFor } from '../../../core/domain/questions';
import { sectionAt } from '../../books/domain/book';

@Component({
  selector: 'kb-note-editor',
  imports: [FormsModule],
  templateUrl: './note-editor.html',
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .stack {
        gap: 12px;
        margin: 0;
      }
      .choices {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 14px;
      }
      .choices label {
        font-size: 14px;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 8px;
        line-height: 1.45;
        padding-block: 5px;
      }
      .choices input[type='radio'] {
        appearance: auto;
        accent-color: var(--green);
        padding: 0;
        width: 17px;
        height: 17px;
        min-height: 0;
        margin: 0;
        flex: none;
      }
      .notice {
        background: var(--sand);
        padding: 10px 14px;
        color: var(--ink);
        border-radius: 12px;
      }
      .recipient {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        align-items: center;
        gap: 10px;
        overflow-wrap: anywhere;
      }
      select {
        min-width: 0;
      }
      .controls {
        justify-content: flex-end;
      }
      @media (max-width: 580px) {
        .recipient {
          grid-template-columns: 1fr;
          gap: 4px;
        }
        .tabs {
          gap: 4px;
        }
        .tabs button {
          padding: 9px 8px;
        }
      }
    `,
  ],
})
export class NoteEditor {
  constructor() {
    watchDraft(() => !!this.text().trim());
  }

  private study = inject(StudyService);
  readonly questions = inject(QuestionsService);
  readonly fixed = input<'note' | 'question'>();
  readonly text = model('');
  readonly page = model.required<number>();
  readonly done = output<void>();
  readonly area = viewChild.required<ElementRef<HTMLTextAreaElement>>('area');
  readonly asking = linkedSignal(() => this.fixed() === 'question');
  readonly selected = signal('');
  readonly shared = signal(false);
  readonly saving = signal(false);
  readonly group = computed(() => {
    const groups = this.questions.groups();
    return this.selected()
      ? groups.find((g) => g.id === this.selected())
      : groups.length === 1
        ? groups[0]
        : undefined;
  });
  readonly valid = computed(
    () =>
      !!this.text().trim() &&
      Number.isInteger(this.page()) &&
      this.page() >= 0 &&
      this.page() <= 328,
  );
  readonly section = computed(() => sectionAt(this.page()));
  editing?: string;
  private word?: string;

  edit(note: Note & { key: string }, copy = false) {
    this.editing = copy ? undefined : note.key;
    this.word = note.word;
    this.text.set(note.text);
    this.page.set(note.page);
    this.mode(copy || note.question);
    this.area().nativeElement.focus();
    this.area().nativeElement.scrollIntoView({ block: 'center' });
  }
  mode(question: boolean) {
    this.asking.set(question);
    this.selected.set('');
    this.shared.set(false);
  }
  reset() {
    this.text.set('');
    this.word = this.editing = undefined;
    this.mode(false);
    this.done.emit();
  }
  async submit(send: boolean) {
    if (this.saving() || !this.valid()) return;
    this.saving.set(true);
    try {
      const page = this.page(),
        text = this.text();
      if (send) {
        const g = this.group();
        if (!g || !this.asking() || text.length > 4000) return;
        const target = targetFor(g, this.study.user()!.id, this.shared() ? 'group' : 'private');
        if (!target) return;
        await this.questions.enqueue({
          page,
          text,
          target,
          title: g.title,
          recipient: g.teacherName || 'Преподаватель',
        });
      } else {
        await this.study.addNote(
          { page, text, word: this.word, question: this.asking() },
          this.editing,
        );
      }
      this.reset();
    } catch (e) {
      this.study.fail(e);
    } finally {
      this.saving.set(false);
    }
  }
}
