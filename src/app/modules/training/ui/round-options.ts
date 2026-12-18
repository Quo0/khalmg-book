import { Component, computed, ElementRef, input, model, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Direction } from '../domain/study';

@Component({
  selector: 'kb-round-options',
  imports: [FormsModule],
  templateUrl: './round-options.html',
  styleUrl: './round-options.scss',
})
export class RoundOptions {
  readonly quiz = input.required<boolean>();
  readonly assignment = input.required<boolean>();
  readonly total = input.required<number>();
  readonly availablePrevious = input.required<number>();
  readonly size = model.required<number | null>();
  readonly direction = model.required<Direction>();
  readonly previous = model.required<boolean>();
  readonly count = input.required<number>();
  readonly explanation = input.required<string>();
  readonly opened = signal(false);
  readonly custom = signal<number | null>(null);
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('settings');
  readonly invalid = computed(() => {
    const n = this.custom();
    return n === null || !Number.isInteger(n) || n < 1 || n > this.total();
  });
  readonly name = computed(() => (this.quiz() ? 'теста' : 'тренировки'));
  show() {
    this.opened.set(true);
    this.custom.set(this.count());
    this.dialog().nativeElement.showModal();
  }
  choose(n: number, all = false) {
    this.custom.set(Number.isNaN(n) ? null : n);
    if (!this.invalid()) this.size.set(all ? Infinity : n);
  }
}
