import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TeacherOverview } from '../../../core/domain/journal';
import { StudyService } from '../../../core/application/study.service';
import { QuestionsService } from '../../../core/application/questions.service';
import { deadlineDate, quantity } from '../../../core/ui/format';
import { InstallPrompt } from '../../../core/ui/install-prompt';
import { HelpLink } from '../../../core/ui/help-link';
import { TourHint, TourStart } from '../../../core/ui/tour-hint';
import { TeacherTour } from '../../../core/application/teacher-tour';

@Component({
  selector: 'kb-teacher-overview',
  imports: [RouterLink, FormsModule, DatePipe, InstallPrompt, HelpLink, TourHint, TourStart],
  templateUrl: './teacher-overview.html',
  styleUrl: './teacher-overview.scss',
})
export class TeacherOverviewPage {
  readonly tour = inject(TeacherTour);
  readonly data = input.required<TeacherOverview>();
  readonly last = input<string | null>();
  readonly archived = input(false);
  readonly creating = input(false);
  readonly refresh = output<void>();
  readonly create = output<void>();
  readonly study = inject(StudyService);
  readonly questions = inject(QuestionsService);
  readonly query = signal('');
  readonly rows = computed(() => (this.archived() ? this.data().archived : this.data().active));
  readonly searchable = computed(() => this.archived() || this.rows().length >= 9);
  readonly filtered = computed(() => {
    const text = this.searchable() ? this.query().trim().toLowerCase() : '';
    return this.rows().filter((row) => row.group.title.toLowerCase().includes(text));
  });
  readonly quantity = quantity;
  deadline(iso: string) {
    const now = this.study.now();
    const day = new Date(now);
    const date = new Date(iso + 'T00:00:00').getTime();
    if (date === day.setHours(0, 0, 0, 0)) return 'Сегодня';
    if (date === day.setDate(day.getDate() + 1)) return 'Завтра';
    return 'До ' + deadlineDate(iso, now);
  }
}
