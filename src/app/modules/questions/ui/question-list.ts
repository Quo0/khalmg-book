import { Workspace } from '../../../core/application/workspace';
import { RouteTabs, routeTabs } from '../../../core/ui/route-tabs';
import { Component, computed, inject, input, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { QuestionsService } from '../../../core/application/questions.service';
import { QuestionThread, QueuedQuestion } from '../../../core/domain/questions';
import { sectionAt } from '../../books/domain/book';

@Component({
  selector: 'kb-question-list',
  imports: [RouteTabs, RouterLink, DatePipe],
  templateUrl: './question-list.html',
  styleUrl: './questions.scss',
})
export class QuestionList implements OnInit {
  readonly study = inject(StudyService);
  readonly questions = inject(QuestionsService);
  readonly group = input('');
  readonly inbox = input(false);
  readonly section = sectionAt;
  private readonly workspace = inject(Workspace);
  readonly feedback = computed(() =>
    this.inbox()
      ? this.workspace.feedbackNotices().filter((n) => !this.sections.active() || n.unread)
      : [],
  );
  readonly notices = computed(() =>
    this.inbox() ? this.workspace.notices().filter((n) => !this.sections.active() || n.unread) : [],
  );
  refresh() {
    if (this.inbox() && this.workspace.student()) void this.study.sync();
    void this.questions.refresh();
  }
  readonly rows = computed(() =>
    this.questions.visible().filter((q) => {
      if (this.group()) return q.role === 'teacher' && q.group === this.group();
      if (this.inbox()) return q.role === 'student' || q.role === 'teacher';
      return q.role !== 'teacher';
    }),
  );
  readonly waiting = computed(
    () => this.rows().filter((q) => q.target && q.last === 'student').length,
  );
  readonly tabs = computed(() =>
    this.group()
      ? ['Все', 'Ждут ответа', 'Отвеченные']
      : this.inbox()
        ? ['Все', 'Непрочитанные']
        : ['Мои вопросы', 'В группе', 'Архив'],
  );
  readonly sections = routeTabs(this.tabs, 'questions');
  readonly filtered = computed(() =>
    this.rows()
      .filter((q) => this.matches(q))
      .sort((a, b) => Number(b.unread) - Number(a.unread)),
  );
  readonly queue = computed(() =>
    this.questions.visibleQueue().filter((q) => !this.group() || q.target.group === this.group()),
  );
  ngOnInit() {
    this.refresh();
  }
  private matches(q: QuestionThread) {
    const f = this.sections.active();
    if (this.group())
      return !f || (f === 1 ? !!q.target && q.last === 'student' : q.last === 'teacher');
    if (this.inbox()) return !f || q.unread;
    return f === 0
      ? q.role === 'student'
      : f === 1
        ? q.visibility === 'group'
        : q.role === 'archive';
  }
  discard(row: QueuedQuestion) {
    if (confirm('Удалить неотправленное сообщение с этого устройства?'))
      void this.study.run(() => this.questions.discard(row));
  }
  async copy(row: QueuedQuestion) {
    try {
      await navigator.clipboard.writeText(row.text);
      this.study.flash('Текст скопирован');
    } catch {
      this.study.flash('Выделите текст и скопируйте его вручную');
    }
  }
}
@Component({
  imports: [QuestionList, RouterLink],
  template: `<div class="heading">
      <h1>{{ workspace.student() ? 'Уведомления' : 'Вопросы' }}</h1>
      @if (workspace.student()) {
        <a class="link" routerLink="/mine" [queryParams]="{ tab: 4 }">Мои вопросы →</a>
      } @else {
        <a class="link" routerLink="/group" [queryParams]="{ mode: 'teach' }">Мои группы →</a>
      }
    </div>
    <kb-question-list [inbox]="true" />`,
})
export class QuestionsInbox {
  readonly workspace = inject(Workspace);
}
