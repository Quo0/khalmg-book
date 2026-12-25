import { computed, resource, signal, type Signal } from '@angular/core';
import { lessons } from '../../books/domain/book';
import type { GrammarKind } from '../../books/domain/grammar';
import { grammarLessons } from '../../books/domain/grammar-index';
import {
  grammarCatalog,
  grammarRound,
  grammarSelection,
  markTasks,
  type GrammarTask,
} from '../domain/grammar-round';

export class GrammarSetup {
  readonly mixed = signal(true);
  readonly size = signal<number | null>(null);
  readonly kind = signal<GrammarKind | 'all'>('all');
  readonly packs = resource({
    params: () => (this.active() ? true : undefined),
    loader: () =>
      Promise.all(
        lessons
          .filter((s) => grammarLessons.has(s.lesson!))
          .map(async (s) => (await grammarLessons.get(s.lesson!)!()).default),
      ),
  });
  private readonly catalog = computed(() =>
    grammarCatalog(this.packs.hasValue() ? this.packs.value() : []),
  );
  readonly tasks = computed(() => this.catalog().flatMap((g) => g.tasks));

  // Сначала учитываем уроки из подборки слов. После первого изменения дерево хранит свой выбор.
  private readonly manual = signal<Set<string> | null>(null);
  readonly marked = computed(() => {
    const manual = this.manual();
    if (manual) return manual;
    const ids = this.sourceLessons();
    return new Set(
      this.tasks()
        .filter((t) => !ids || ids.includes(t.step.lesson))
        .map((t) => t.key),
    );
  });
  readonly groups = computed(() =>
    this.catalog().map((group) => ({
      ...group,
      title: lessons.find((s) => s.lesson === group.lesson)?.title,
      ...grammarSelection(group.tasks, this.marked()),
      topics: group.topics.map((topic) => ({
        ...topic,
        ...grammarSelection(topic.tasks, this.marked()),
      })),
    })),
  );
  readonly selected = computed(() =>
    this.groups()
      .filter((g) => g.count)
      .map((g) => g.lesson),
  );
  readonly chosen = computed(() => this.tasks().filter((t) => this.marked().has(t.key)));
  readonly steps = computed(() =>
    this.chosen()
      .filter((t) => this.kind() === 'all' || t.kind === this.kind())
      .map((t) => t.step),
  );
  readonly count = computed(() => Math.min(this.steps().length, this.size() ?? Infinity));

  constructor(
    private readonly active: Signal<boolean>,
    private readonly sourceLessons: Signal<number[] | undefined>,
  ) {}

  mark(tasks: GrammarTask[], checked: boolean) {
    this.manual.set(markTasks(this.marked(), tasks, checked));
  }

  selectAll(checked: boolean) {
    this.manual.set(checked ? new Set(this.tasks().map((t) => t.key)) : new Set());
  }

  round() {
    return grammarRound(this.steps(), this.count(), this.mixed());
  }
}
