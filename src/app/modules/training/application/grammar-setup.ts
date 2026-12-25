import { computed, linkedSignal, resource, signal, type Signal } from '@angular/core';
import { lessons } from '../../books/domain/book';
import { grammarLessons } from '../../books/domain/grammar-index';
import { grammarRound, grammarTopics } from '../domain/grammar-round';

export class GrammarSetup {
  readonly available = lessons.filter((s) => grammarLessons.has(s.lesson!));
  readonly selected = linkedSignal(() => {
    const ids = this.sourceLessons();
    return this.available.map((s) => s.lesson!).filter((n) => !ids || ids.includes(n));
  });
  readonly mixed = signal(true);
  readonly size = signal<number | null>(null);
  readonly packs = resource({
    params: () => (this.active() && this.selected().length ? this.selected() : undefined),
    loader: ({ params }) =>
      Promise.all(params.map(async (id) => (await grammarLessons.get(id)!()).default)),
  });
  private readonly excluded = signal(new Set<string>());
  readonly groups = computed(() =>
    grammarTopics(this.packs.hasValue() ? this.packs.value() : [], this.excluded()),
  );
  readonly topics = computed(() => this.groups().flatMap((g) => g.topics));
  readonly chosen = computed(() => this.topics().filter((t) => t.checked));
  readonly steps = computed(() => this.chosen().flatMap((t) => t.steps));
  readonly count = computed(() => Math.min(this.steps().length, this.size() ?? Infinity));

  constructor(
    private readonly active: Signal<boolean>,
    private readonly sourceLessons: Signal<number[] | undefined>,
  ) {}

  setTopics(keys: string[], checked: boolean) {
    this.excluded.update((previous) => {
      const next = new Set(previous);
      for (const key of keys) {
        if (checked) next.delete(key);
        else next.add(key);
      }
      return next;
    });
  }
  selectAll(checked: boolean) {
    this.setTopics(
      this.topics().map((t) => t.key),
      checked,
    );
  }

  round() {
    return grammarRound(this.steps(), this.count(), this.mixed());
  }
}
