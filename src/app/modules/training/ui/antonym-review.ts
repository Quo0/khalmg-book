import { Component, input } from '@angular/core';
import type { AntonymPair } from '../domain/antonyms';

@Component({
  selector: 'kb-antonym-review',
  template: ` @for (pair of pairs(); track pair) {
    <div class="pair">
      @for (term of [pair.left, pair.right]; track term; let first = $first) {
        <div>
          <strong lang="xal">{{ term.word }}</strong>
          <p>
            {{ term.ru }}
            @if (term.context) {
              <span>· {{ term.context }}</span>
            }
          </p>
          <small>
            @for (entry of term.entries; track entry.id) {
              <span>Ур. {{ entry.lesson }}, № {{ entry.number }}{{ $last ? '' : ' · ' }}</span>
            }
          </small>
        </div>
        @if (first) {
          <i class="pi pi-arrows-h" aria-hidden="true"></i>
        }
      }
      @if (pair.contextual) {
        <small class="context">По контексту</small>
      }
    </div>
  }`,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 335px), 1fr));
      gap: 10px;
    }
    .pair {
      background: var(--paper);
      border-radius: 14px;
      border: 1px solid var(--line);
      padding: 14px 10px;
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 6px;
      text-align: center;
      overflow-wrap: anywhere;
    }
    strong {
      font-size: 20px;
      color: var(--green);
    }
    i {
      color: var(--gold);
    }
    p {
      font-size: 15px;
    }
    small {
      font-size: 12px;
    }
    .context {
      grid-column: 1/-1;
      color: var(--accent);
    }
  `,
})
export class AntonymReview {
  readonly pairs = input.required<AntonymPair[]>();
}
