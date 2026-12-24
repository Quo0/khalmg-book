import { Component, DestroyRef, inject, OnInit, signal, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { AssignmentLibrary } from '../../../core/application/assignment-library';
import { StudyService } from '../../../core/application/study.service';
import { watchDraft, Workspace } from '../../../core/application/workspace';
import { Assignment } from '../../../core/domain/cloud';
import { groupJournal } from '../../../core/domain/journal';
import {
  editSummary,
  isWritten,
  splitPrompts,
  writtenChanged,
  lessonNumbers,
  previewAssignment,
  ready,
  toggleLesson,
} from '../../../core/domain/assignments';
import { catalog, lessons } from '../../books/domain/book';
import { AssignmentPublisher } from './assignment-publisher';
import { TeacherReview } from './teacher-review';

@Component({
  selector: 'kb-teacher-editor',
  imports: [FormsModule, RouterLink, AssignmentPublisher, TeacherReview],
  templateUrl: './teacher-editor.html',
  styleUrl: './teacher-editor.scss',
  host: { class: 'stack' },
})
export class TeacherEditor implements OnInit {
  readonly review = signal<Assignment | null>(null);
  openReview() {
    const group = this.group() || this.workspace.activeGroups()[0]?.id || '';
    this.review.set(previewAssignment(this.a, group));
  }
  readonly group = input('');
  readonly study = inject(StudyService);
  readonly workspace = inject(Workspace);
  private readonly library = inject(AssignmentLibrary);
  private readonly router = inject(Router);
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly lessons = lessons;
  readonly ready = ready;
  readonly saving = signal(false);
  readonly message = signal('');
  readonly lessonNumbers = lessonNumbers;
  lesson = 1;
  a: Assignment = {
    id: crypto.randomUUID(),
    group: '',
    lesson: 1,
    lessons: [1],
    title: '',
    deadline: '',
    direction: 'k',
    words: [],
    tasks: [],
    materialIds: [],
    createdAt: Date.now(),
  };
  items: { id: string; text: string; kind: 'check' | 'written' }[] = [];
  instruction = '';
  get writtenCount() {
    return this.items.filter((t) => t.kind === 'written').length;
  }
  get requiresCopy() {
    return !!this.original && writtenChanged(this.original, this.a);
  }
  split(i: number) {
    const lines = splitPrompts(this.items[i].text);
    if (lines.length < 2) return;
    this.items.splice(
      i,
      1,
      ...lines.map((text) => ({ id: crypto.randomUUID(), text, kind: 'written' as const })),
    );
    this.change();
  }
  private timer?: ReturnType<typeof setTimeout>;
  private dirty = false;
  private queue = Promise.resolve();
  missing = false;
  readonly dueOnly = this.query.has('due');
  original?: Assignment;
  notifyOverride?: boolean;
  comment = '';
  get summary() {
    const started = this.results?.results.some(
      (r) => r.score?.count || r.score?.tasks.length || r.score?.pending,
    );
    return this.original
      ? editSummary(this.original, this.a, Date.now(), !!started)
      : { changes: [], notify: false };
  }
  get notify() {
    return this.notifyOverride ?? this.summary.notify;
  }
  get results() {
    const g = this.workspace.activeGroups().find((g) => g.id === this.group());
    if (!g || !this.original) return undefined;
    return groupJournal(g, this.study.classroom(), this.study.now()).current.find(
      (c) => c.a.id === this.original!.id,
    );
  }
  get changedWork() {
    const prev = this.original;
    return (
      prev &&
      (prev.direction !== this.a.direction ||
        prev.words.join() !== this.a.words.join() ||
        JSON.stringify(prev.tasks) !== JSON.stringify(this.a.tasks))
    );
  }
  update() {
    if (!this.original || this.requiresCopy || !ready(this.a) || !this.a.deadline || this.saving())
      return;
    if (
      this.changedWork &&
      !confirm(
        'Изменится состав задания. Выполнили · ' +
          (this.results?.done ?? 0) +
          '. Прежние ответы сохранятся, но может потребоваться дополнительная работа. Продолжить?',
      )
    )
      return;
    this.saving.set(true);
    void this.study
      .run(async () => {
        const changes = this.summary.changes;
        await this.study.groups.changeAssignments(
          'edit',
          this.group(),
          [this.a],
          this.notify && changes.length ? { changes, comment: this.comment } : undefined,
        );
        this.dirty = false;
        await this.study.sync();
        this.study.flash('Изменения сохранены');
        await this.back();
      })
      .finally(() => this.saving.set(false));
  }
  back() {
    return this.router.navigate(['/group'], {
      queryParams: {
        mode: 'teach',
        group: this.group(),
        view: 'assignments',
        assignment: this.original?.id,
      },
    });
  }
  copy() {
    void this.study.run(async () => {
      const draft = await this.library.copy(this.a);
      this.dirty = false;
      await this.router.navigate(['/group'], {
        queryParams: { mode: 'teach', group: this.group(), view: 'new', draft: draft.id },
      });
    });
  }
  constructor() {
    watchDraft(() => this.dirty);
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }
  ngOnInit() {
    const draft = this.query.get('draft');
    const edited = this.query.get('edit');
    if (edited) {
      this.original = this.study
        .classroom()
        .work.find((a) => a.id === edited && a.group === this.group());
      if (!this.original || !this.results) {
        this.missing = true;
        return;
      }
      this.a = structuredClone(this.original);
      this.a.taskIds = this.a.tasks.map((_, i) => this.a.taskIds?.[i] ?? String(i));
    } else if (draft) {
      const found = this.library.drafts().find((d) => d.id === draft);
      if (!found) {
        this.missing = true;
        return;
      }
      this.a = structuredClone(found);
    } else this.a.group = this.group();
    this.lesson = this.a.lesson;
    this.instruction = this.a.written?.instruction ?? '';
    this.items = this.a.tasks.map((text, i) => ({
      text,
      id: this.a.taskIds?.[i] ?? String(i),
      kind: isWritten(this.a, i) ? 'written' : 'check',
    }));
  }
  words() {
    return catalog.filter((w) => w.lesson === this.lesson);
  }
  count(l: number) {
    return catalog.filter((w) => w.lesson === l && this.a.words.includes(w.id)).length;
  }
  get files() {
    return this.workspace
      .materials()
      .filter((m) => m.group === this.a.group && lessonNumbers(this.a).includes(m.lesson));
  }
  addLesson() {
    const n = this.lessons.find((l) => !lessonNumbers(this.a).includes(l.lesson!))?.lesson;
    if (n) {
      this.lesson = n;
      this.a.lessons = [...lessonNumbers(this.a), n];
      this.change();
    }
  }
  replaceLesson(n: number) {
    if (lessonNumbers(this.a).includes(n)) {
      this.lesson = n;
      return;
    }
    const old = this.lesson;
    if (!this.removeLesson(old, true)) return;
    this.a.lessons = [...this.a.lessons!, n];
    this.a.lesson = this.a.lessons[0];
    this.lesson = n;
    this.change();
  }
  removeLesson(n: number, replacing = false) {
    const ids = catalog.filter((w) => w.lesson === n).map((w) => w.id);
    const files = this.files.filter((f) => f.lesson === n).map((f) => f.id);
    if (
      (this.count(n) || this.a.materialIds?.some((id) => files.includes(id))) &&
      !confirm('Убрать урок вместе с выбранными словами и материалами?')
    )
      return false;
    this.a.words = this.a.words.filter((w) => !ids.includes(w));
    this.a.materialIds = this.a.materialIds?.filter((id) => !files.includes(id)) ?? [];
    this.a.lessons = lessonNumbers(this.a).filter((l) => l !== n);
    if (!replacing) {
      this.lesson = this.a.lesson = this.a.lessons[0];
      this.change();
    }
    return true;
  }
  toggle(ids: string[]) {
    this.a.words = toggleLesson(this.a.words, ids);
    this.change();
  }
  all() {
    this.toggle(this.words().map((w) => w.id));
  }
  file(id: string) {
    this.a.materialIds = toggleLesson(this.a.materialIds ?? [], [id]);
    this.change();
  }
  add() {
    this.items.push({
      id: crypto.randomUUID(),
      text: '',
      kind: this.writtenCount ? 'written' : 'check',
    });
    if (this.writtenCount) this.change();
  }
  move(i: number, by: number) {
    this.items.splice(i + by, 0, ...this.items.splice(i, 1));
    this.change();
  }
  change() {
    const tasks = this.items.filter((t) => t.text.trim() || t.kind === 'written');
    this.a.tasks = tasks.map((t) => t.text.trim());
    this.a.taskIds = tasks.map((t) => t.id);
    const taskIds = tasks.filter((t) => t.kind === 'written').map((t) => t.id);
    if (taskIds.length) this.a.written = { instruction: this.instruction.trim(), taskIds };
    else delete this.a.written;
    this.dirty = true;
    if (this.original) return;
    this.message.set('Сохраняем…');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.study.run(() => this.persist()), 1200);
  }
  private persist() {
    clearTimeout(this.timer);
    const snapshot = structuredClone(this.a);
    const write = this.queue.then(() => this.library.save(snapshot));
    this.queue = write.catch(() => this.message.set('Не удалось сохранить черновик'));
    return write.then(() => {
      if (JSON.stringify(snapshot) === JSON.stringify(this.a)) {
        this.dirty = false;
        this.message.set('Черновик сохранён');
      }
    });
  }
  save(publisher?: AssignmentPublisher) {
    if (this.saving()) return;
    this.saving.set(true);
    void this.study
      .run(async () => {
        await this.persist();
        if (publisher) publisher.open(this.a, 'draft', this.group());
        else
          await this.router.navigate(['/group'], {
            queryParams: {
              mode: 'teach',
              group: this.group() || null,
              view: 'assignments',
              drafts: 1,
            },
          });
      })
      .finally(() => this.saving.set(false));
  }
}
