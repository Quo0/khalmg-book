import { Component, input } from '@angular/core';
import type { MiniGame } from './games';

@Component({
  selector: 'a[kbGameLink]',
  host: { '[title]': "'Сыграть в «' + game().title + '»'" },
  template: `
    <img [src]="game().icon" alt="" width="32" height="29" />
    {{ game().title }}
    <i class="pi pi-play" aria-hidden="true"></i>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      gap: 10px;
      padding: 4px 16px;
      border-radius: 14px;
      background: var(--sand);
      border: 1px solid color-mix(in srgb, var(--gold) 22%, transparent);
      font-weight: 600;
      max-width: 100%;
      overflow-wrap: anywhere;
    }
    i {
      color: var(--gold);
      font-size: 13px;
    }
    @media (max-width: 580px) {
      :host {
        padding-inline: 8px;
        gap: 6px;
        font-size: 14px;
      }
      img {
        width: 25px;
      }
      i {
        display: none;
      }
    }
    @media (max-width: 365px) {
      :host {
        font-size: 13px;
        gap: 4px;
        padding-inline: 6px;
      }
      img {
        width: 21px;
      }
    }
  `,
})
export class GameLink {
  readonly game = input.required<MiniGame>({ alias: 'kbGameLink' });
}
