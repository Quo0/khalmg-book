import { Component, input, signal } from '@angular/core';
import { assignmentCount, quantity } from '../../../core/ui/format';
import type { GrammarSetup } from '../application/grammar-setup';

@Component({
  selector: 'kb-grammar-topics',
  templateUrl: './grammar-topics.html',
  styleUrl: './grammar-topics.scss',
})
export class GrammarTopics {
  readonly setup = input.required<GrammarSetup>();
  readonly expanded = signal(new Set<string>());
  readonly count = assignmentCount;
  readonly quantity = quantity;
  collapse() {
    this.expanded.set(new Set());
  }
  toggle(key: string, tree: HTMLElement, row: HTMLElement) {
    this.expanded.update((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
    if (!this.expanded().has(key)) return;
    // После раскрытия показываем хотя бы первый пункт, прокручивая только дерево.
    requestAnimationFrame(() => {
      const first = row.nextElementSibling?.firstElementChild;
      if (!first) return;
      const bounds = tree.getBoundingClientRect();
      if (first.getBoundingClientRect().bottom > bounds.bottom) {
        tree.scrollTop += row.getBoundingClientRect().top - bounds.top;
      }
    });
  }
}
