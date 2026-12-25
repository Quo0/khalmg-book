import { Component, input, model, output, signal } from '@angular/core';
import {
  selectAntonym,
  type AntonymPair,
  type AntonymRound,
  type AntonymTerm,
} from '../domain/antonyms';
import { AntonymReview } from './antonym-review';

@Component({
  selector: 'kb-antonym-field',
  imports: [AntonymReview],
  template: `
    @let game = round();
    <div class="tools">
      <div class="bar">
        <b>{{ game.solved.length }} / {{ pairs().length }}</b>
        <progress
          [value]="game.solved.length"
          [max]="pairs().length"
          aria-label="Собрано пар"
        ></progress>
        <button
          class="link"
          [attr.aria-pressed]="translations()"
          (click)="translations.set(!translations())"
        >
          <i
            class="pi"
            [class.pi-eye]="!translations()"
            [class.pi-eye-slash]="translations()"
            aria-hidden="true"
          ></i>
          {{ translations() ? 'Скрыть перевод' : 'Показать перевод' }}
        </button>
      </div>
      <div class="message" role="status" [class.error]="game.wrong">
        @if (game.selected; as current) {
          <span>
            @if (game.wrong) {
              Не пара.
            }
            Найдите пару к «<b lang="xal">{{ current.word }}</b
            >»
            @if (current.context) {
              ({{ current.context }})
            }
          </span>
          <button class="link" (click)="pick(current)" aria-label="Снять выбор">
            <i class="pi pi-times" aria-hidden="true"></i>
          </button>
        } @else if (game.solved[0]; as last) {
          <img src="/antonyms.svg" width="28" height="26" alt="" />
          <span
            ><b lang="xal">{{ last.left.word }} — {{ last.right.word }}</b> · {{ last.left.ru }} —
            {{ last.right.ru }}</span
          >
        } @else {
          Нажмите на два противоположных по смыслу слова.<span class="drag-hint"
            >Можно перетащить одно на другое.</span
          >
        }
      </div>
    </div>
    <div
      class="pool"
      [class.limited]="game.limit !== 'all'"
      [class.translated]="translations()"
      role="group"
      aria-label="Слова"
    >
      @for (t of game.pool; track t ?? $index) {
        @if (t) {
          <button
            draggable="true"
            [class.variants]="t.entries.length > 1"
            [attr.aria-pressed]="game.selected === t"
            [class.wrong]="game.wrong === t"
            (click)="pick(t)"
            (dragstart)="drag($event, t)"
            (dragover)="$event.preventDefault()"
            (dragend)="dragging = undefined"
            (drop)="drop($event, t)"
          >
            <strong lang="xal">{{ t.word }}</strong>
            @if (t.context) {
              <small>{{ t.context }}</small>
            }
            @if (translations()) {
              <small class="hint">{{ t.ru }}</small>
            }
          </button>
        } @else {
          <span class="vacant" aria-hidden="true"></span>
        }
      }
    </div>
    @if (game.solved.length) {
      <details>
        <summary>Собранные пары · {{ game.solved.length }}</summary>
        <kb-antonym-review [pairs]="game.solved" />
      </details>
    }
  `,
  styleUrl: './antonym-field.scss',
})
export class AntonymField {
  readonly pairs = input.required<AntonymPair[]>();
  readonly round = model.required<AntonymRound>();
  readonly completed = output<void>();
  readonly translations = signal(false);
  dragging?: AntonymTerm;

  pick(word: AntonymTerm) {
    this.round.update((r) => selectAntonym(r, this.pairs(), word));
    if (!this.round().pool.length) this.completed.emit();
  }

  drag(event: DragEvent, word: AntonymTerm) {
    event.dataTransfer?.setData('text/plain', word.word);
    this.dragging = word;
    this.round.update((r) => ({ ...r, selected: word, wrong: undefined }));
  }

  drop(event: DragEvent, word: AntonymTerm) {
    event.preventDefault();
    if (this.dragging && this.dragging !== word) this.pick(word);
    this.dragging = undefined;
  }
}
