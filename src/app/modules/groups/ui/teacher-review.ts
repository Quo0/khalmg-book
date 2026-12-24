import { Component, input, linkedSignal, TemplateRef } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Assignment } from '../../../core/domain/cloud';
import { ReviewDeck } from '../../review/ui/review-deck';
import { StudentPreview } from './student-preview';
import { HelpLink } from '../../../core/ui/help-link';

@Component({
  selector: 'kb-teacher-review',
  imports: [NgTemplateOutlet, ReviewDeck, StudentPreview, HelpLink],
  template: `
    <div class="tabs" role="group" aria-label="Разделы проверки">
      @if (results()) {
        <button [attr.aria-pressed]="tab() === 'results'" (click)="tab.set('results')">
          Результаты
        </button>
      }
      @if (assignment().words.length) {
        <button [attr.aria-pressed]="tab() === 'cards'" (click)="tab.set('cards')">Карточки</button>
      }
      <button
        data-tour-target="preview"
        [attr.aria-pressed]="tab() === 'preview'"
        (click)="tab.set('preview')"
      >
        Глазами ученика
      </button>
    </div>
    <kb-help-link
      [topic]="tab() === 'results' ? 'journal' : 'preview'"
      [label]="tab() === 'results' ? 'Как читать результаты' : 'Как проверить материал'"
    />
    @switch (tab()) {
      @case ('results') {
        <ng-container [ngTemplateOutlet]="results()" />
      }
      @case ('cards') {
        @defer (on immediate) {
          <kb-review-deck [assignment]="assignment()" />
        } @loading {
          <p role="status">Загружаем карточки…</p>
        }
      }
      @case ('preview') {
        @defer (on immediate) {
          <kb-student-preview [assignment]="assignment()" [lessonOnly]="lessonOnly()" />
        } @loading {
          <p role="status">Открываем предпросмотр…</p>
        }
      }
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    kb-review-deck,
    kb-student-preview {
      margin: 0 var(--pad, 0) var(--pad, 0);
    }
    .tabs {
      display: flex;
      flex-wrap: wrap;
      margin: 0 0 14px;
      border-bottom: 1px solid var(--line);
      gap: 4px;
    }
    button {
      flex: 1;
      padding: 10px 8px;
      color: var(--dim);
      font-weight: 600;
      background: none;
      border: 0;
      border-bottom: 3px solid transparent;
    }
    button[aria-pressed='true'] {
      color: var(--green);
      border-color: currentColor;
      background: var(--mint);
      border-radius: 10px 10px 0 0;
    }
    @media (max-width: 550px) {
      button {
        font-size: 14px;
        padding: 8px 3px;
      }
    }
  `,
})
export class TeacherReview {
  readonly assignment = input.required<Assignment>();
  readonly results = input<TemplateRef<unknown> | null>(null);
  readonly lessonOnly = input(false);
  // При синхронизации объект задания обновляется даже без изменения его содержимого.
  readonly tab = linkedSignal<string, 'results' | 'cards' | 'preview'>({
    source: () =>
      [this.assignment().group, this.assignment().id, !!this.assignment().words.length].join(':'),
    computation: (key, previous) =>
      previous?.source === key
        ? previous.value
        : this.results()
          ? 'results'
          : this.assignment().words.length
            ? 'cards'
            : 'preview',
  });
}
