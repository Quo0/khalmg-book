import { Location } from '@angular/common';
import { Component, inject, input, output } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

@Component({
  selector: 'kb-lotus-toolbar',
  imports: [RouterLink],
  template: `<header class="bar">
    @if (fromTraining) {
      <button class="link back" (click)="location.back()" aria-label="К тренировке">
        <i class="pi pi-arrow-left" aria-hidden="true"></i><span>К тренировке</span>
      </button>
    } @else {
      <a
        class="link back"
        [routerLink]="fromWords ? '/words' : '/train'"
        [replaceUrl]="true"
        [queryParams]="{ lesson: 'colors' }"
        [attr.aria-label]="fromWords ? 'К словарю' : 'К тренировке'"
      >
        <i class="pi pi-arrow-left" aria-hidden="true"></i>
        <span>{{ fromWords ? 'К словарю' : 'К тренировке' }}</span>
      </a>
    }
    <div class="modes" role="group" aria-label="Направление">
      <button
        [attr.aria-pressed]="!reverse()"
        [disabled]="disabled()"
        (click)="changed.emit(false)"
      >
        Слово → цвет
      </button>
      <button [attr.aria-pressed]="reverse()" [disabled]="disabled()" (click)="changed.emit(true)">
        Цвет → слово
      </button>
    </div>
  </header>`,
  styles: `
    .back {
      display: flex;
      gap: 10px;
      align-items: center;
      min-height: 44px;
      color: var(--green);
    }
    .modes {
      display: flex;
      padding: 4px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: color-mix(in srgb, var(--bg) 55%, var(--line));
      button {
        font-size: 15px;
        font-weight: 600;
        padding: 10px 18px;
        border-radius: 12px;
        white-space: nowrap;
        color: var(--dim);
      }
      [aria-pressed='true'] {
        color: var(--green);
        background: var(--paper);
        box-shadow: 0 1px 4px #1b402319;
        opacity: 1;
      }
    }
    @media (max-width: 880px) {
      .modes button {
        font-size: 14px;
        padding: 8px 12px;
      }
    }
    @media (max-width: 430px) {
      .back {
        min-width: 42px;
        justify-content: center;
      }
      .back span {
        display: none;
      }
      .modes {
        flex: auto;
      }
      .modes button {
        flex: 1;
        padding-inline: 4px;
      }
    }
    @media (max-width: 365px) {
      .modes button {
        font-size: 13px;
      }
      .bar {
        gap: 5px;
      }
    }
  `,
})
export class LotusToolbar {
  readonly location = inject(Location);
  readonly fromTraining = inject(Router).currentNavigation()?.extras.info === 'training';
  readonly fromWords = inject(ActivatedRoute).snapshot.queryParamMap.get('from') === 'words';
  readonly reverse = input.required<boolean>();
  readonly disabled = input.required<boolean>();
  readonly changed = output<boolean>();
}
