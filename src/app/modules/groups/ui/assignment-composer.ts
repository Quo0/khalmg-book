import { watchDraft } from '../../../core/application/workspace';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { Assignment } from '../../../core/domain/cloud';
import { lessons, catalog } from '../../books/domain/book';
import { Direction } from '../../training/domain/study';

@Component({
  selector: 'kb-assignment-composer',
  imports: [RouterLink, FormsModule],
  templateUrl: './assignment-composer.html',
})
export class AssignmentComposer {
  constructor() {
    watchDraft(
      () => !!(this.taskTitle.trim() || this.tasks.trim() || this.choices.size || this.deadline),
    );
  }

  private readonly study = inject(StudyService);
  readonly saving = signal(false);
  lesson = 1;
  lessons = lessons;
  choices = new Set<string>();
  direction: Direction = 'k';
  tasks = '';
  deadline = '';
  taskTitle = '';
  words() {
    return catalog.filter((w) => w.lesson === this.lesson);
  }
  pick(id: string) {
    if (this.choices.has(id)) this.choices.delete(id);
    else this.choices.add(id);
  }
  all() {
    this.choices = this.choices.size ? new Set() : new Set(this.words().map((w) => w.id));
  }
  publish() {
    if (this.saving()) return;
    const a: Assignment = {
      id: crypto.randomUUID(),
      group: 'local',
      title: this.taskTitle,
      deadline: this.deadline,
      words: [...this.choices],
      direction: this.direction,
      tasks: this.tasks
        .split('\n')
        .map((t) => t.trim())
        .filter(Boolean),
      lesson: this.lesson,
    };
    this.saving.set(true);
    void this.study
      .run(async () => {
        await this.study.put('plan:' + a.id, JSON.stringify(a));
        await this.study.sync();
        this.study.flash('Сохранено');
        this.choices.clear();
        this.taskTitle = this.tasks = '';
      })
      .finally(() => this.saving.set(false));
  }
}
