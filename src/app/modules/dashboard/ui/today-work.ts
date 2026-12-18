import { Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ClassroomService } from '../../../core/application/classroom.service';
import { workStatus } from '../../../core/domain/journal';
import { StudyService } from '../../../core/application/study.service';
import { QuestionsService } from '../../../core/application/questions.service';

@Component({
  selector: 'kb-today-work',
  imports: [DatePipe, RouterLink],
  templateUrl: './today-work.html',
  styleUrl: './today-work.scss',
})
export class TodayWork {
  readonly study = inject(StudyService);
  readonly classroom = inject(ClassroomService);
  private readonly questions = inject(QuestionsService);
  readonly teaching = computed(() => {
    const groups = this.classroom.groups().filter((g) => g.teacher === this.study.user()?.id);
    const waiting = this.questions
      .threads()
      .filter(
        (q) =>
          q.role === 'teacher' &&
          q.target &&
          q.last === 'student' &&
          groups.some((g) => g.id === q.group),
      );
    return { groups, waiting };
  });
  readonly pending = computed(() =>
    this.study
      .myWork()
      .map((a) => {
        const score = this.study.progress(a);
        return { a, score, status: workStatus(a, score, this.study.now()) };
      })
      .filter((row) => row.status !== 'Выполнено' && row.status !== 'Без содержимого')
      .sort((left, right) => left.a.deadline.localeCompare(right.a.deadline)),
  );
}
