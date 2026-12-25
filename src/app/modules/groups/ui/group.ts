import { toSignal } from '@angular/core/rxjs-interop';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { QuestionsService } from '../../../core/application/questions.service';
import { Workspace, watchDraft } from '../../../core/application/workspace';
import { TeacherEditor } from './teacher-editor';
import { AssignmentTable } from './assignment-table';
import { TeacherJournal } from './teacher-journal';
import { TeacherOverviewPage } from './teacher-overview';
import { GroupHeader } from './group-header';
import { teacherOverview, waitingForTeacher } from '../../../core/domain/journal';
import { StudentAssignments } from './student-assignments';
import { ClassroomService } from '../../../core/application/classroom.service';
import { Invitations } from './invitations';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from '../../../core/application/study.service';
import { assignmentCount, deadlineDate } from '../../../core/ui/format';
import { Material } from '../../../core/domain/cloud';
import { lessons } from '../../books/domain/book';
import { AssignmentComposer } from './assignment-composer';
import { MaterialList } from '../../materials/ui/material-list';
import { MaterialComposer } from '../../materials/ui/material-composer';
import { QuestionList } from '../../questions/ui/question-list';
import { HelpLink } from '../../../core/ui/help-link';
import { TeacherHelp } from '../../../core/application/teacher-help';
import { TourHint } from '../../../core/ui/tour-hint';
import type { GuideTopic } from '../../../core/domain/teacher-guide';
@Component({
  imports: [
    RouterLink,
    FormsModule,
    Invitations,
    NgTemplateOutlet,
    TeacherJournal,
    TeacherEditor,
    AssignmentTable,
    TeacherOverviewPage,
    GroupHeader,
    StudentAssignments,
    AssignmentComposer,
    MaterialComposer,
    MaterialList,
    QuestionList,
    HelpLink,
    TourHint,
  ],
  templateUrl: './group.html',
  styleUrl: './group.scss',
})
export class GroupPage {
  private readonly help = inject(TeacherHelp);
  private readonly helpTopics: Partial<Record<string, GuideTopic>> = {
    journal: 'journal',
    students: 'invite',
    invite: 'invite',
    questions: 'questions',
    assignments: 'changes',
    materials: 'materials',
  };
  study = inject(StudyService);
  readonly workspace = inject(Workspace);
  user = this.study.user()!;
  classroom = inject(ClassroomService);
  readonly questions = inject(QuestionsService);
  private readonly destroy = inject(DestroyRef);
  private readonly creationKey = 'kb-create-group:' + this.user.id;
  readonly creating = signal(false);
  private readonly lastKey = 'kb-teaching-group:' + this.user.id;
  readonly lastGroup = signal(localStorage.getItem(this.lastKey));
  private readonly router = inject(Router);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
  readonly mode = this.workspace.groupMode;
  navigate(mode: 'learn' | 'teach' | 'all', group?: string) {
    return this.router.navigate(['/group'], { queryParams: { mode, group } });
  }
  readonly groups = this.workspace.groups;
  readonly assignmentCount = assignmentCount;
  readonly deadlineDate = deadlineDate;
  private sectionHelp(): GuideTopic | null {
    if (!this.workspace.teacher()) return null;
    const view = this.view();
    if (view === 'new') return this.params().has('edit') ? 'changes' : 'assignment';
    if (view === 'create') return 'groups';
    if (!this.current()) return view === 'assignments' ? 'assignment' : null;
    return this.helpTopics[view] ?? null;
  }
  constructor() {
    effect(() => this.help.groupTopic.set(this.sectionHelp()));
    this.destroy.onDestroy(() => this.help.groupTopic.set(null));
    watchDraft(() => this.showCreation() && !!this.title.trim());
    effect(() => {
      const mode = this.workspace.mode();
      this.title = mode === 'student' ? '' : (this.pendingCreation()?.title ?? '');
      if (mode !== 'student') untracked(() => void this.study.run(() => this.classroom.refresh()));
    });
    effect(() => {
      const id = this.current()?.id;
      if (
        this.mode() !== 'teach' ||
        !id ||
        id !== this.params().get('group') ||
        id === this.lastGroup()
      )
        return;
      this.lastGroup.set(id);
      localStorage.setItem(this.lastKey, id);
    });
  }
  reload() {
    void this.study.run(async () => {
      await this.study.sync();
      await this.classroom.refresh();
      if (this.workspace.teacher()) await this.questions.refresh();
    });
  }
  enrol(group: string) {
    void this.study.run(async () => {
      await this.classroom.change({ action: 'enrol', group });
      await this.navigate('learn', group);
    });
  }
  readonly archived = computed(
    () =>
      this.params().get('scope') === 'archived' &&
      (this.workspace.teacher() || !!this.workspace.archivedGroups().length),
  );
  readonly editorKey = computed(
    () => this.params().get('edit') ?? this.params().get('draft') ?? 'new',
  );
  readonly compact = computed(() => this.params().has('member'));
  readonly summary = computed(() =>
    teacherOverview(
      this.groups(),
      this.study.classroom(),
      this.questions.threads(),
      this.study.now(),
    ),
  );
  readonly multiple = computed(
    () =>
      this.workspace.student() &&
      (this.groups().length > 1 || !!this.workspace.archivedGroups().length),
  );
  current = computed(() => {
    const selected = this.groups().find((g) => g.id === this.params().get('group'));
    if (this.workspace.teacher())
      return this.params().get('view') === 'create' ? undefined : selected;
    return this.multiple() ? selected : (selected ?? this.groups()[0]);
  });
  readonly studentRows = computed(() => {
    const rows = this.workspace.studentPlans();
    return this.archived()
      ? rows
          .filter((r) => r.group.archivedAt)
          .sort((a, b) => b.group.archivedAt! - a.group.archivedAt!)
      : rows.filter((r) => !r.group.archivedAt);
  });
  readonly overview = computed(() => this.multiple() && !this.current());
  readonly managing = computed(() => !this.workspace.student() && !!this.current());
  student = computed(() => this.current()?.members.some((m) => m.id === this.user.id));
  readonly canReadQuestions = computed(
    () => this.managing() && this.mode() === 'teach' && this.current()?.teacher === this.user.id,
  );
  readonly waiting = computed(() =>
    this.canReadQuestions()
      ? this.questions
          .threads()
          .filter((q) => q.group === this.current()?.id && waitingForTeacher(q))
      : [],
  );
  readonly tabs = [
    { key: 'journal', label: 'Журнал', icon: 'pi-table' },
    { key: 'assignments', label: 'Задания', icon: 'pi-check-square' },
    { key: 'questions', label: 'Вопросы', icon: 'pi-comments' },
    { key: 'materials', label: 'Материалы', icon: 'pi-paperclip' },
    { key: 'students', label: 'Ученики', icon: 'pi-users' },
  ];
  readonly view = computed(() => {
    const p = this.params();
    const view = p.get('view') ?? (p.has('questions') ? 'questions' : 'journal');
    if (this.workspace.admin() && view === 'new') return 'journal';
    if (this.current()?.archivedAt && (view === 'new' || view === 'invite')) return 'journal';
    if (view === 'questions' && !this.canReadQuestions()) return 'journal';
    return [
      'assignments',
      'questions',
      'students',
      'materials',
      'new',
      'invite',
      'create',
    ].includes(view)
      ? view
      : 'journal';
  });
  open(view: string, assignment?: string) {
    return this.router.navigate(['/group'], {
      queryParams: { mode: this.mode(), group: this.current()?.id, view, assignment },
    });
  }
  switchGroup(group: string) {
    const view = this.tabs.some((t) => t.key === this.view()) ? this.view() : 'journal';
    return this.router.navigate(['/group'], { queryParams: { mode: this.mode(), group, view } });
  }
  cancelCreation() {
    this.title = '';
    return this.navigate(this.mode());
  }
  readonly plan = computed(() =>
    this.user.local
      ? this.workspace.localPlan()
      : this.workspace.studentPlans().find((plan) => plan.group.id === this.current()?.id),
  );
  title = '';
  readonly lessons = lessons;
  readonly materials = computed(() =>
    this.workspace.materials().filter((m) => m.group === this.current()?.id),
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
  readonly showCreation = computed(
    () => !this.workspace.student() && (!this.groups().length || this.view() === 'create'),
  );

  private pendingCreation(): { title: string; requestId: string } | undefined {
    try {
      const saved = JSON.parse(sessionStorage.getItem(this.creationKey) ?? 'null');
      if (
        typeof saved?.title === 'string' &&
        typeof saved.requestId === 'string' &&
        /^[a-zA-Z0-9_-]{1,100}$/.test(saved.requestId)
      )
        return saved;
    } catch {
      // An unreadable draft must not prevent opening the group page.
    }
    return undefined;
  }
  create() {
    const title = this.title.trim();
    if (!title || !this.showCreation() || this.creating()) return;
    const mode = this.mode();
    const navigation = this.router.lastSuccessfulNavigation();
    this.creating.set(true);
    void this.study.run(async () => {
      try {
        const previous = this.pendingCreation();
        const requestId = previous?.title === title ? previous.requestId : crypto.randomUUID();
        sessionStorage.setItem(this.creationKey, JSON.stringify({ title, requestId }));
        const id = await this.study.groups.create(title, requestId);
        if (this.pendingCreation()?.requestId === requestId)
          sessionStorage.removeItem(this.creationKey);
        if (!this.destroy.destroyed && this.router.lastSuccessfulNavigation() === navigation)
          this.title = '';
        await this.study.sync();
        if (!this.destroy.destroyed && this.router.lastSuccessfulNavigation() === navigation) {
          await this.navigate(mode, id);
          this.study.flash('Группа создана');
        }
      } finally {
        this.creating.set(false);
      }
    });
  }
}
