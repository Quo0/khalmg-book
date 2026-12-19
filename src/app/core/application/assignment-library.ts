import { computed, inject, Injectable } from '@angular/core';
import { StudyService, parse } from './study.service';
import { Assignment } from '../domain/cloud';
import { issue } from '../domain/assignments';

@Injectable({ providedIn: 'root' })
export class AssignmentLibrary {
  private readonly study = inject(StudyService);
  private readonly all = computed(() => {
    const fields = this.study.fields();
    const order = parse<string[]>(fields['draft-order'], []);
    const drafts = Object.entries(fields)
      .filter(([k, v]) => k.startsWith('draft:') && v)
      .map(([, v]) => parse<Assignment | null>(v, null))
      .filter((a): a is Assignment => !!a && Array.isArray(a.words) && Array.isArray(a.tasks));
    const ranks = new Map(order.map((id, i) => [id, i]));
    return drafts.sort(
      (a, b) =>
        (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity) ||
        (a.createdAt ?? 0) - (b.createdAt ?? 0),
    );
  });
  readonly drafts = computed(() => this.all().filter((a) => !a.deletedAt));
  readonly trash = computed(() =>
    this.all().filter((a) => a.deletedAt && a.deletedAt + 30 * 86400000 > this.study.now()),
  );
  restore(a: Assignment) {
    const copy = { ...a };
    delete copy.deletedAt;
    return this.save(copy);
  }
  save(a: Assignment) {
    return this.study.put('draft:' + a.id, JSON.stringify({ ...a, deadline: '' }));
  }
  remove(a: Assignment) {
    return this.save({ ...a, deletedAt: Date.now() });
  }
  async copy(a: Assignment) {
    const next = issue(a, a.group, '');
    next.title = a.title + ' · копия';
    await this.save(next);
    return next;
  }
  move(i: number, by: number) {
    const ids = this.drafts().map((a) => a.id);
    ids.splice(i + by, 0, ...ids.splice(i, 1));
    return this.study.put('draft-order', JSON.stringify(ids));
  }
}
