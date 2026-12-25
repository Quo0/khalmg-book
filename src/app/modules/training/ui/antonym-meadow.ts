import { Component, input } from '@angular/core';
import type { AntonymPair } from '../domain/antonyms';

@Component({
  selector: 'kb-antonym-meadow',
  template: ` <div class="sky">
    <ng-content />
    <div class="field" aria-hidden="true">
      @for (pair of blooms(); track pair; let i = $index) {
        <img
          src="/antonyms.svg"
          alt=""
          [style.left.%]="((blooms().length - i - 1) * 37 + 13) % 97"
          [style.bottom.px]="((blooms().length - i - 1) % 3) * 4 - 3"
        />
      }
    </div>
  </div>`,
  styles: `
    .sky {
      position: relative;
      isolation: isolate;
      background: #f9e8c6 url(/steppe.svg) no-repeat right center / auto 120%;
      color: #412e21;
      border-radius: var(--radius);
      padding: 20px 4% 40px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      align-items: start;
      justify-content: center;
      min-height: 146px;
    }
    .sky::before,
    .field {
      position: absolute;
      inset: 0;
      z-index: -1;
      content: '';
    }
    .sky::before {
      background: linear-gradient(
        90deg,
        #faebce 0%,
        #f9e8c6 calc(100% - 315px),
        #f9e8c600 calc(100% - 192px)
      );
    }
    .field {
      background: linear-gradient(
        178deg,
        transparent 83%,
        #a4a953 83.4% 88%,
        #6b8b49 88.4% 94%,
        #396958 94.4%
      );
      pointer-events: none;
    }
    img {
      width: clamp(20px, 3.5vw, 35px);
      position: absolute;
      transform-origin: bottom;
      margin-left: -8px;
      filter: drop-shadow(0 1px 1px #43311222);
    }
    @media (prefers-reduced-motion: no-preference) {
      img {
        animation: bloom 0.38s ease-out;
      }
      @keyframes bloom {
        from {
          transform: scale(0) rotate(-15deg);
        }
        78% {
          transform: scale(1.12) rotate(5deg);
        }
      }
    }
    @media (max-width: 620px) {
      .sky {
        min-height: var(--meadow-height, 112px);
        padding: 9px 14px 26px;
        background-size: auto max(100%, 106px);
        background-position: right -26px center;
      }
      .sky::before {
        background: linear-gradient(90deg, #faebce 20%, #f9e8c6 50%, #f9e8c600 73%);
      }
    }
  `,
})
export class AntonymMeadow {
  readonly blooms = input<AntonymPair[]>([]);
}
