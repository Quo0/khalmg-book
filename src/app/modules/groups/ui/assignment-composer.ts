import { Component, inject, input } from '@angular/core';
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
  private readonly study = inject(StudyService);
  readonly group = input.required<string>();
  readonly local = this.study.user()!.local;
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
    const a: Assignment = {
      id: crypto.randomUUID(),
      group: this.group(),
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
    void this.study.run(async () => {
      if (this.local) await this.study.put('plan:' + a.id, JSON.stringify(a));
      else await this.study.groups.publish(a);
      await this.study.sync();
      this.study.flash('Сохранено');
      this.choices.clear();
      this.taskTitle = this.tasks = '';
    });
  }
}
