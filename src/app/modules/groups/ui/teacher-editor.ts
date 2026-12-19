import { Component, DestroyRef, inject, OnInit, signal, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { AssignmentLibrary } from '../../../core/application/assignment-library';
import { StudyService } from '../../../core/application/study.service';
import { watchDraft, Workspace } from '../../../core/application/workspace';
import { Assignment } from '../../../core/domain/cloud';
import { lessonNumbers, ready, toggleLesson } from '../../../core/domain/assignments';
import { catalog, lessons } from '../../books/domain/book';
import { AssignmentPublisher } from './assignment-publisher';

@Component({
  selector: 'kb-teacher-editor',
  imports: [FormsModule, RouterLink, AssignmentPublisher],
  templateUrl: './teacher-editor.html',
  styleUrl: './teacher-editor.scss',
  host: { class: 'stack' },
})
export class TeacherEditor implements OnInit {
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
  items: { id: string; text: string }[] = [];
  private timer?: ReturnType<typeof setTimeout>;
  private dirty = false;
  private queue = Promise.resolve();
  missing = false;
  constructor() {
    watchDraft(() => this.dirty);
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }
  ngOnInit() {
    const draft = this.query.get('draft');
    if (draft) {
      const found = this.library.drafts().find((d) => d.id === draft);
      if (!found) {
        this.missing = true;
        return;
      }
      this.a = structuredClone(found);
    } else this.a.group = this.group();
    this.lesson = this.a.lesson;
    this.items = this.a.tasks.map((text, i) => ({ text, id: this.a.taskIds?.[i] ?? String(i) }));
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
    this.items.push({ id: crypto.randomUUID(), text: '' });
  }
  move(i: number, by: number) {
    this.items.splice(i + by, 0, ...this.items.splice(i, 1));
    this.change();
  }
  change() {
    const tasks = this.items.filter((t) => t.text.trim());
    this.a.tasks = tasks.map((t) => t.text.trim());
    this.a.taskIds = tasks.map((t) => t.id);
    this.dirty = true;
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
        if (publisher) publisher.open(this.a, this.group());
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
