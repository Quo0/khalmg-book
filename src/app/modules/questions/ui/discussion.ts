import { Workspace, watchDraft } from '../../../core/application/workspace';
import { Component, inject, OnDestroy, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { QuestionsService } from '../../../core/application/questions.service';
import { StudyService } from '../../../core/application/study.service';
import type { QuestionMessage, QuestionThread } from '../../../core/domain/questions';
import { sectionAt } from '../../books/domain/book';

@Component({
  imports: [RouterLink, DatePipe, FormsModule],
  templateUrl: './discussion.html',
  styleUrl: './questions.scss',
})
export class QuestionDiscussion implements OnDestroy {
  readonly workspace = inject(Workspace);
  constructor() {
    watchDraft(() => !!this.text.trim());
  }
  readonly study = inject(StudyService);
  readonly questions = inject(QuestionsService);
  private route = inject(ActivatedRoute);
  readonly from = this.route.snapshot.queryParams['from'];
  readonly section = sectionAt;
  readonly sending = signal(false);
  text = '';
  private subscription = this.route.paramMap.subscribe((params) => {
    this.text = '';
    this.questions.select(params.get('id') || '');
  });
  ngOnDestroy() {
    this.subscription.unsubscribe();
    this.questions.select('');
  }
  isMine(q: QuestionThread, m: QuestionMessage) {
    if (m.role === 'student') return q.role === 'student' || q.role === 'archive';
    return q.role === 'teacher' && q.target?.teacherEpoch === m.teacherEpoch;
  }
  async reply(q: QuestionThread) {
    if (!q.target || this.sending() || !this.text.trim()) return;
    this.sending.set(true);
    try {
      await this.questions.enqueue({
        target: q.target,
        thread: q.id,
        page: q.page,
        text: this.text,
        title: q.title,
        recipient: q.role === 'teacher' ? q.studentName || 'Ученик' : q.teacherName,
      });
      this.text = '';
    } catch (e) {
      this.study.fail(e);
    } finally {
      this.sending.set(false);
    }
  }
  hide(q: QuestionThread) {
    if (confirm('Снять публикацию? Группа больше не увидит этот диалог.'))
      void this.study.run(() => this.questions.hide(q.id));
  }
}
