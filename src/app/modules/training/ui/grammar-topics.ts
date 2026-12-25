import { Component, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { GrammarSetup } from '../application/grammar-setup';

@Component({
  selector: 'kb-grammar-topics',
  imports: [NgTemplateOutlet],
  template: `
    @let config = setup();
    @if (config.topics().length) {
      <div class="desktop">
        <ng-container *ngTemplateOutlet="list" />
      </div>
      <button class="mobile action" aria-haspopup="dialog" (click)="dialog.showModal()">
        Выбрать темы · {{ config.chosen().length }} из {{ config.topics().length }}
      </button>
      <dialog #dialog aria-label="Темы грамматики">
        <div class="stack">
          <ng-container *ngTemplateOutlet="list" />
          <button class="primary" [disabled]="!config.count()" (click)="dialog.close()">
            Готово
          </button>
        </div>
      </dialog>
    }
    <ng-template #list>
      <div class="bar">
        <b aria-live="polite"
          >Темы · {{ config.chosen().length }} из {{ config.topics().length }}</b
        >
        @if (config.chosen().length) {
          <button class="link" (click)="config.selectAll(false)">Снять все</button>
        } @else {
          <button class="link" (click)="config.selectAll(true)">Выбрать все</button>
        }
      </div>
      <div class="topics">
        @for (group of config.groups(); track group.lesson) {
          <div role="group" [attr.aria-label]="'Темы урока ' + group.lesson">
            <p class="eyebrow">Урок {{ group.lesson }}</p>
            <div class="checklist">
              @for (topic of group.topics; track topic.key) {
                <label>
                  <input
                    type="checkbox"
                    [checked]="topic.checked"
                    (change)="config.setTopics([topic.key], !topic.checked)"
                  />
                  <span>{{ topic.unit.title }}</span>
                  <small aria-hidden="true">{{ topic.steps.length }}</small>
                </label>
              }
            </div>
          </div>
        }
      </div>
      @if (!config.chosen().length) {
        <small role="status">Отметьте хотя бы одну тему.</small>
      }
    </ng-template>
  `,
  styleUrl: './grammar-topics.scss',
})
export class GrammarTopics {
  readonly setup = input.required<GrammarSetup>();
}
