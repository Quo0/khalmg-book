import {
  Component,
  ElementRef,
  input,
  model,
  output,
  viewChildren,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EditableSection, questionLabels, splitPrompts } from '../../../core/domain/assignments';
import { QuestionKind } from '../../../core/domain/cloud';

@Component({
  selector: 'kb-task-builder',
  imports: [FormsModule],
  templateUrl: './task-builder.html',
  styleUrl: './task-builder.scss',
})
export class TaskBuilder {
  readonly sections = input.required<EditableSection[]>();
  readonly selected = model(0);
  readonly changed = output<void>();
  readonly labels = questionLabels;
  readonly kinds: QuestionKind[] = ['check', 'written', 'audio'];
  readonly icons = { check: 'pi-check-square', written: 'pi-pencil', audio: 'pi-microphone' };
  readonly hints = {
    check: 'Например, прочитайте диалог на странице 32',
    written: 'Введите вопрос или вставьте предложения, каждое с новой строки',
    audio: 'Например, прочитайте диалог вслух и запишите свой голос',
  };
  private readonly entries = viewChildren<ElementRef<HTMLElement>>('entry');
  private readonly title = viewChild<ElementRef<HTMLTextAreaElement>>('titleField');
  private readonly prompts = viewChildren<ElementRef<HTMLTextAreaElement>>('prompt');
  get current() {
    return this.sections()[this.selected()];
  }
  get hasResponses() {
    return this.sections().some((s) => s.blocks.some((b) => b.kind !== 'check'));
  }
  select(index: number, block?: number) {
    this.selected.set(index);
    requestAnimationFrame(() => {
      const entry = this.entries()[index]?.nativeElement;
      if (entry?.parentElement) {
        const nav = entry.parentElement;
        if (
          entry.offsetTop < nav.scrollTop ||
          entry.offsetTop + entry.offsetHeight > nav.scrollTop + nav.clientHeight
        )
          nav.scrollTop = entry.offsetTop - 4;
      }
      const field = block === undefined ? this.title() : this.prompts()[block];
      field?.nativeElement.focus({ preventScroll: true });
      field?.nativeElement.scrollIntoView({ block: 'nearest' });
    });
  }
  addTask() {
    const sections = this.sections();
    sections.push({
      id: crypto.randomUUID(),
      title: '',
      blocks: [{ id: crypto.randomUUID(), kind: 'check', text: '' }],
    });
    this.select(sections.length - 1);
    this.changed.emit();
  }
  removeTask() {
    if (
      (this.current.title.trim() || this.current.blocks.some((b) => b.text.trim())) &&
      !confirm('Удалить задачу вместе со всеми её вопросами?')
    )
      return;
    this.sections().splice(this.selected(), 1);
    this.selected.set(Math.max(0, Math.min(this.selected(), this.sections().length - 1)));
    this.changed.emit();
  }
  add(kind: QuestionKind) {
    this.current.blocks.push({ id: crypto.randomUUID(), text: '', kind });
    this.select(this.selected(), this.current.blocks.length - 1);
    this.changed.emit();
  }
  moveTask(by: number) {
    const index = this.selected() + by;
    this.sections().splice(index, 0, ...this.sections().splice(this.selected(), 1));
    this.select(index);
    this.changed.emit();
  }
  move(i: number, by: number) {
    const blocks = this.current.blocks;
    blocks.splice(i + by, 0, ...blocks.splice(i, 1));
    this.changed.emit();
  }
  transfer(i: number, to: number) {
    const [block] = this.current.blocks.splice(i, 1);
    const target = this.sections()[to];
    target.blocks.push(block);
    this.select(to, target.blocks.length - 1);
    this.changed.emit();
  }
  split(i: number) {
    const { id, kind, text } = this.current.blocks[i];
    const lines = splitPrompts(text);
    if (lines.length < 2) return;
    this.current.blocks.splice(
      i,
      1,
      ...lines.map((line, n) => ({ id: n ? crypto.randomUUID() : id, kind, text: line })),
    );
    this.changed.emit();
  }
}
