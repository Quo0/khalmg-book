import { Component, input, output } from '@angular/core';

@Component({
  selector: 'kb-training-tabs',
  template: `
    <h1>Тренировка</h1>
    <div role="tablist" aria-label="Раздел тренировки" (keydown)="move($event, words, exercises)">
      <button
        #words
        type="button"
        role="tab"
        id="words-tab"
        aria-controls="training-panel"
        [attr.aria-selected]="!grammar()"
        [tabIndex]="grammar() ? -1 : 0"
        (click)="choose.emit(false)"
      >
        <i class="pi pi-clone" aria-hidden="true"></i>Слова
      </button>
      <button
        #exercises
        type="button"
        role="tab"
        id="grammar-tab"
        aria-controls="training-panel"
        [attr.aria-selected]="grammar()"
        [tabIndex]="grammar() ? 0 : -1"
        (click)="choose.emit(true)"
      >
        <i class="pi pi-objects-column" aria-hidden="true"></i>Грамматика
      </button>
    </div>
  `,
  styles: `
    :host,
    div,
    button {
      display: flex;
      align-items: center;
    }
    :host {
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    div {
      background: color-mix(in srgb, var(--line) 70%, var(--bg));
      border-radius: 16px;
      gap: 4px;
      padding: 4px;
    }
    button {
      min-width: 145px;
      justify-content: center;
      gap: 10px;
      font-weight: 600;
      color: var(--dim);
      border-radius: 12px;
      min-height: 44px;
    }
    button[aria-selected='true'] {
      background: var(--green);
      color: var(--paper);
      box-shadow: 0 2px 5px #25423d1a;
    }
    @media (min-width: 711px) and (max-height: 810px) {
      h1 {
        font-size: 32px;
      }
      button {
        min-height: 37px;
      }
    }
    @media (max-width: 710px) {
      h1 {
        font-size: clamp(22px, 6.5vw, 28px);
      }
      button {
        font-size: 14px;
        min-width: 0;
        padding: 0 12px;
        min-height: 38px;
      }
      div {
        gap: 2px;
        padding: 3px;
      }
    }
    @media (max-width: 530px) {
      i {
        display: none;
      }
      button {
        padding: 0 10px;
      }
    }
    @media (max-width: 379px) {
      button {
        padding: 0 8px;
        font-size: 13px;
      }
    }
    @media (max-width: 349px) {
      div {
        width: 100%;
      }
      button {
        flex: 1;
      }
    }
  `,
})
export class TrainingTabs {
  readonly grammar = input.required<boolean>();
  readonly choose = output<boolean>();
  move(event: KeyboardEvent, words: HTMLButtonElement, exercises: HTMLButtonElement) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const showGrammar = event.key === 'End' || (event.key !== 'Home' && !this.grammar());
    (showGrammar ? exercises : words).focus();
    this.choose.emit(showGrammar);
  }
}
