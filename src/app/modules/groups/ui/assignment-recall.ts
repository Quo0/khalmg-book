import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AssignmentLibrary } from '../../../core/application/assignment-library';
import { StudyService } from '../../../core/application/study.service';
import { Assignment, Group } from '../../../core/domain/cloud';
import { groupJournal } from '../../../core/domain/journal';

@Component({
  selector: 'kb-assignment-recall',
  template: `
    <dialog
      #panel
      aria-labelledby="recall-title"
      (cancel)="busy() && $event.preventDefault()"
      (close)="source.set(undefined)"
    >
      @if (source(); as a) {
        <div class="stack">
          <h2 id="recall-title">Вернуть в черновики?</h2>
          <p>
            Задание «{{ a.title }}» и уведомление о нём исчезнут у учеников группы «{{
              group().title
            }}» после синхронизации.
          </p>
          @if (progress(); as p) {
            @if (p.started) {
              <b>Начали · {{ p.started }}. Выполнили · {{ p.done }}.</b>
            }
          }
          <p>
            При повторном назначении ученики начнут заново. Прежнее задание с результатами можно
            восстановить из корзины в течение 30 дней.
          </p>
          @if (error()) {
            <p role="alert">{{ error() }}</p>
          }
          <div class="bar wrap">
            <button type="button" class="link" [disabled]="busy()" (click)="panel.close()">
              Отмена
            </button>
            <button
              type="button"
              class="primary"
              [disabled]="busy() || !study.online()"
              (click)="confirm(a)"
            >
              {{ busy() ? 'Возвращаем…' : 'Вернуть в черновики' }}
            </button>
          </div>
        </div>
      }
    </dialog>
  `,
  styleUrl: './assignment-dialog.scss',
  styles: ':host { display: contents; }',
})
export class AssignmentRecall {
  private readonly library = inject(AssignmentLibrary);
  private readonly router = inject(Router);
  readonly study = inject(StudyService);
  readonly group = input.required<Group>();
  readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  readonly source = signal<Assignment | undefined>(undefined);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly progress = computed(() => {
    const id = this.source()?.id;
    const column = groupJournal(
      this.group(),
      this.study.classroom(),
      this.study.now(),
    ).current.find((c) => c.a.id === id);
    if (!column) return;
    const started = column.results.filter(
      ({ score }) => score?.pending || score?.count || score?.tasks.length,
    ).length;
    return { started, done: column.done };
  });
  open(a: Assignment) {
    if (this.busy() || this.group().id !== a.group || this.group().archivedAt) return;
    this.error.set('');
    this.source.set(a);
    this.panel().nativeElement.showModal();
  }
  async confirm(a: Assignment) {
    if (this.busy() || this.group().id !== a.group || this.group().archivedAt) return;
    this.busy.set(true);
    try {
      await this.library.recall(a);
    } catch {
      this.error.set('Не удалось подтвердить возврат. Обновите список заданий и попробуйте снова.');
      return;
    } finally {
      this.busy.set(false);
    }
    this.panel().nativeElement.close();
    this.study.flash('Задание возвращено в черновики');
    await this.router.navigate(['/group'], {
      queryParams: { mode: 'teach', group: a.group, view: 'assignments', drafts: 1 },
    });
  }
}
