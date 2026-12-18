import { toSignal } from '@angular/core/rxjs-interop';
import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ClassroomService } from '../../../core/application/classroom.service';
import { Invitations } from './invitations';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from '../../../core/application/study.service';
import { FileStorage, Assignment, Material, taskKey, canTeach } from '../../../core/domain/cloud';
import { lessons, catalog } from '../../books/domain/book';
import { AssignmentComposer } from './assignment-composer';
import { MaterialList } from '../../materials/ui/material-list';
import { MaterialComposer } from '../../materials/ui/material-composer';
import { QuestionList } from '../../questions/ui/question-list';
@Component({
  imports: [
    RouterLink,
    FormsModule,
    Invitations,
    DatePipe,
    AssignmentComposer,
    MaterialComposer,
    MaterialList,
    QuestionList,
  ],
  templateUrl: './group.html',
})
export class GroupPage {
  study = inject(StudyService);
  private store = inject(FileStorage);
  user = this.study.user()!;
  classroom = inject(ClassroomService);
  private readonly router = inject(Router);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
  readonly mode = computed(() => {
    const params = this.params();
    if (!this.classroom.canTeach() || params.has('learn') || params.get('mode') === 'learn')
      return 'learn';
    if (
      this.user.admin &&
      !params.has('teach') &&
      (params.get('mode') === 'all' || (params.has('group') && !params.has('mode')))
    )
      return 'all';
    return 'teach';
  });
  navigate(mode: 'learn' | 'teach' | 'all', group?: string) {
    return this.router.navigate(['/group'], { queryParams: { mode, group } });
  }
  groups = computed(() =>
    this.classroom
      .groups()
      .filter(
        (g) =>
          this.mode() === 'all' ||
          (this.mode() === 'teach'
            ? g.teacher === this.user.id
            : g.members.some((m) => m.id === this.user.id)),
      ),
  );
  constructor() {
    void this.study.run(() => this.classroom.refresh());
  }
  reload() {
    void this.study.run(async () => {
      await this.study.sync();
      await this.classroom.refresh();
    });
  }
  completed(student: string) {
    return this.classroom.results(this.current()!, student).filter((r) => r.status === 'Выполнено')
      .length;
  }
  remove(group: string, id: string, name: string) {
    if (confirm('Исключить ' + name + ' из группы? Личный прогресс сохранится.'))
      void this.study.run(() => this.classroom.change({ action: 'remove', group, id }));
  }
  enrol(group: string) {
    void this.study.run(async () => {
      await this.classroom.change({ action: 'enrol', group });
      await this.navigate('learn', group);
    });
  }
  readonly selected = computed(() => this.params().get('group'));
  current = computed(() => this.groups().find((g) => g.id === this.selected()) ?? this.groups()[0]);
  teacher = computed(() => {
    const group = this.current();
    return !!group && this.mode() !== 'learn' && canTeach(this.study.user(), group);
  });
  student = computed(() => this.current()?.members.some((m) => m.id === this.user.id));
  work = computed(() => {
    const items = this.user.local
      ? this.study.myWork()
      : this.study.classroom().work.filter((a) => a.group === this.current()?.id);
    const selected = this.params().get('assignment');
    return [...items].sort(
      (a, b) =>
        Number(b.id === selected) - Number(a.id === selected) ||
        a.deadline.localeCompare(b.deadline),
    );
  });
  title = '';
  readonly lessons = lessons;
  readonly materials = computed(() =>
    this.study.classroom().materials.filter((m) => m.group === this.current()?.id),
  );
  readonly folders = computed(() => {
    const folders = new Map<number, Material[]>();
    for (const m of this.materials()) {
      if (!folders.has(m.lesson)) folders.set(m.lesson, []);
      folders.get(m.lesson)!.push(m);
    }
    return folders;
  });
  private readonly expanded = signal<Record<string, boolean>>({});
  shown(number: number) {
    return (
      this.expanded()[this.current()?.id + ':' + number] ??
      number === Math.min(...this.folders().keys())
    );
  }
  toggle(number: number) {
    const key = this.current()?.id + ':' + number;
    this.expanded.update((values) => ({ ...values, [key]: !this.shown(number) }));
  }
  describe(a: Assignment) {
    return catalog
      .filter((w) => a.words.includes(w.id))
      .map((w) => w.word || '№' + w.number)
      .join(', ');
  }
  run(fn: () => Promise<unknown>) {
    void this.study.run(async () => {
      await fn();
      await this.study.sync();
      this.study.flash('Сохранено');
    });
  }
  create() {
    this.run(async () => {
      const id = await this.study.groups.create(this.title);
      this.title = '';
      await this.navigate('teach', id);
    });
  }
  book(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f)
      this.run(async () => {
        const digest = await crypto.subtle.digest('SHA-256', await f.arrayBuffer());
        if (
          Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('') !==
          '9826681d92ce6b4a2400c9628900b5835f4140a08a5626f68ae5d6de3bc28d67'
        )
          throw Error('Проверьте издание');
        await this.store.put('library/pkkya1.pdf', f);
      });
  }
  check(a: Assignment, i: number) {
    void this.study.put(taskKey(a, i), this.study.progress(a).tasks.includes(i) ? '' : '1');
  }
}
