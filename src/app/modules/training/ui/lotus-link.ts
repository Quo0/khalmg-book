import { Component } from '@angular/core';

@Component({
  selector: 'a[kbLotusLink]',
  template: `
    <svg viewBox="0 0 40 36" width="32" height="29" aria-hidden="true">
      <path fill="#229778" d="M20 32Q7 36 0 20Q16 19 20 32Q24 19 40 20Q33 36 20 32" />
      <path fill="#ea9642" d="M20 31Q4 25 5 8Q20 13 20 31Q20 13 35 8Q36 25 20 31" />
      <path fill="#c64344" d="M20 30Q7 16 20 1Q33 16 20 30" />
      <circle cx="20" cy="25" r="4" fill="#ffe8a7" />
    </svg>
    Цветной лотос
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
      white-space: nowrap;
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
      svg {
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
      svg {
        width: 21px;
      }
    }
  `,
})
export class LotusLink {}
