import { Component, computed, inject, signal, viewChild, ElementRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AssignmentLibrary } from '../../../core/application/assignment-library';
import { Workspace } from '../../../core/application/workspace';
import { StudyService } from '../../../core/application/study.service';
import { Assignment } from '../../../core/domain/cloud';
import { issue, lessonLabel, ready } from '../../../core/domain/assignments';
import { quantity } from '../../../core/ui/format';
import { HelpLink } from '../../../core/ui/help-link';

@Component({
  selector: 'kb-assignment-publisher',
  imports: [FormsModule, HelpLink],
  template: ` <dialog
    #panel
    aria-labelledby="assign-heading"
    (cancel)="busy() && $event.preventDefault()"
  >
    @if (source(); as a) {
      <form class="stack" (submit)="$event.preventDefault(); publish()">
        <h2 id="assign-heading">Назначить задание</h2>
        <kb-help-link topic="assignment" label="Помощь при выдаче" />
        <div>
          <b>{{ a.title }}</b><small
            >{{ lessonLabel(a) }} · Слов {{ a.words.length }} · Пунктов {{ a.tasks.length }}</small
          >
        </div>
        <label
          >Группа<select name="group" [(ngModel)]="target" required>
            @for (g of groups(); track g.id) {
              <option [value]="g.id">{{ g.title }}</option>
            }
          </select></label
        >
        @if (a.materialIds?.length && a.group !== target()) {
          <p role="status">
            Прикреплённые материалы останутся в исходной группе. В новой группе их можно выбрать при
            редактировании.
          </p>
        }
        <label
          >Срок выполнения<input required name="due" type="date" [(ngModel)]="deadline"
        /></label>
        <label class="announce"
          ><input name="notify" type="checkbox" [(ngModel)]="notify" />Уведомить учеников</label
        >
        @if (notify) {
          <label
            >Комментарий для группы<textarea
              name="comment"
              rows="2"
              maxlength="600"
              [(ngModel)]="comment"
              placeholder="Необязательно"
            ></textarea>
          </label>
        }
        @if (fromDraft) {
          <label class="announce">
            <input type="checkbox" name="keepDraft" [(ngModel)]="keepDraft" [disabled]="busy()" />
            Оставить в черновиках
          </label>
        }
        <div class="bar wrap">
          <button type="button" class="link" [disabled]="busy()" (click)="panel.close()">
            Отмена
          </button>
          <button class="primary" [disabled]="busy() || !selected() || !deadline">
            {{ busy() ? 'Назначаем…' : 'Назначить' }}
            @if (selected(); as g) {
              {{ quantity(g.members.length, 'ученику', 'ученикам', 'ученикам') }}
            }
          </button>
        </div>
      </form>
    }
  </dialog>`,
  styleUrl: './assignment-dialog.scss',
})
export class AssignmentPublisher {
  private readonly study = inject(StudyService);
  private readonly library = inject(AssignmentLibrary);
  private readonly router = inject(Router);
  readonly groups = inject(Workspace).activeGroups;
  readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  readonly lessonLabel = lessonLabel;
  readonly quantity = quantity;
  readonly target = signal('');
  readonly selected = computed(() => this.groups().find((g) => g.id === this.target()));
  readonly busy = signal(false);
  readonly source = signal<Assignment | undefined>(undefined);
  deadline = '';
  fromDraft = false;
  keepDraft = false;
  notify = true;
  comment = '';
  private pending?: Assignment;
  open(a: Assignment, origin: 'draft' | 'assigned', group?: string) {
    if (!ready(a) || !this.groups().length) return;
    this.fromDraft = origin === 'draft';
    this.keepDraft = false;
    this.target.set(this.groups().find((g) => g.id === group)?.id ?? this.groups()[0].id);
    this.source.set(structuredClone(a));
    this.pending = undefined;
    this.deadline = '';
    this.notify = true;
    this.comment = '';
    this.panel().nativeElement.showModal();
  }
  publish() {
    const g = this.selected();
    const source = this.source();
    if (!source || !this.deadline || !g || this.busy()) return;
    if (this.pending?.group !== g.id || this.pending.deadline !== this.deadline)
      this.pending = issue(source, g.id, this.deadline);
    const a = this.pending;
    const finishDraft = this.fromDraft && !this.keepDraft;
    this.busy.set(true);
    void this.study
      .run(async () => {
        await this.study.groups.publish(
          a,
          this.notify ? { changes: [], comment: this.comment } : undefined,
        );
        this.study.classroom.update((data) => ({
          ...data,
          work: [...data.work.filter((w) => w.id !== a.id || w.group !== a.group), a],
        }));
        await this.study.sync();
        let message = 'Задание назначено';
        if (finishDraft) {
          try {
            await this.library.finishDraft(source);
          } catch {
            message = 'Задание назначено, но убрать его из черновиков не удалось';
          }
        }
        this.panel().nativeElement.close();
        this.study.flash(message);
        await this.router.navigate(['/group'], {
          queryParams: { mode: 'teach', group: a.group, view: 'assignments', assignment: a.id },
        });
      })
      .finally(() => this.busy.set(false));
  }
}
