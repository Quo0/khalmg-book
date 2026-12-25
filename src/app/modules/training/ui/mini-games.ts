import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GameLink } from './game-link';
import { games } from './games';

@Component({
  selector: 'kb-mini-games',
  imports: [RouterLink, GameLink],
  template: `
    <section class="box" aria-labelledby="mini-games">
      <h2 id="mini-games">
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path
            d="M7 5.5h10c2.7 0 3.5 2.7 4 5l1 5.4c.6 3.4-2.4 4.5-4.5 2.2L15 15.5H9l-2.5 2.6C4.4 20.4 1.4 19.3 2 15.9l1-5.4c.5-2.3 1.3-5 4-5Z"
          />
          <path d="M6 10.5h4M8 8.5v4m7-1h.1M18 9.5h.1" />
        </svg>
        Мини-игры
      </h2>
      @for (game of games; track game.path) {
        <a
          [kbGameLink]="game"
          [routerLink]="game.path"
          queryParamsHandling="preserve"
          info="training"
        ></a>
      }
    </section>
  `,
  styles: `
    section,
    h2 {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    section.box {
      flex-wrap: wrap;
      padding: 14px clamp(16px, 1.8vw, 22px);
    }
    h2 {
      font-size: clamp(22px, 2vw, 27px);
      margin-right: 12px;
    }
    svg {
      color: var(--accent);
      background: var(--soft);
      width: 30px;
      height: 30px;
      padding: 4px;
      border-radius: 50%;
    }
    @media (max-height: 810px) {
      section.box {
        padding: 10px 14px;
      }
    }
    @media (max-width: 710px) {
      section.box {
        padding: 6px 12px;
        gap: 6px;
        justify-content: space-between;
      }
      h2 {
        font-size: clamp(17px, 4.9vw, 20px);
        margin: 0;
        gap: 8px;
      }
      svg {
        width: 24px;
        height: 24px;
        padding: 3px;
      }
    }
    @media (max-width: 490px) {
      section.box {
        gap: 4px;
        padding-inline: 6px;
      }
      h2 {
        font-size: 16px;
      }
      svg {
        display: none;
      }
      section a {
        flex-direction: column;
        flex: auto;
        gap: 0;
        padding: 2px 4px;
        font-size: 13px;
        line-height: 1.2;
        text-align: center;
      }
    }
    @media (max-width: 359px) {
      h2 {
        width: 100%;
      }
      a {
        flex: auto;
      }
    }
  `,
})
export class MiniGames {
  readonly games = games;
}
