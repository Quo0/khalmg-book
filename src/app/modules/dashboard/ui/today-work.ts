import { Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { workStatus } from '../../../core/domain/journal';
import { StudyService } from '../../../core/application/study.service';

@Component({
  selector: 'kb-today-work',
  imports: [DatePipe, RouterLink],
  templateUrl: './today-work.html',
  styleUrl: './today-work.scss',
})
export class TodayWork {
  readonly study = inject(StudyService);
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
