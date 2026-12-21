import { Component, effect, inject, input, resource } from '@angular/core';
import { FileStorage } from '../../../core/domain/cloud';
@Component({
  selector: 'kb-review-media',
  template: ` @if (blob.hasValue()) {
      @if (image()) {
        <img class="attachment" [src]="blob.value()" [alt]="name()" />
      } @else {
        <audio
          (play)="pauseOthers($event)"
          [src]="blob.value()"
          [attr.aria-label]="name()"
          controls
        ></audio>
      }
      <a [href]="blob.value()" [download]="name()" class="link"
        ><i class="pi pi-download" aria-hidden="true"></i> {{ name() }}</a
      >
    } @else if (blob.error()) {
      <button class="link" (click)="blob.reload()">Загрузить файл снова</button>
    } @else {
      <small>Загружаем файл…</small>
    }`,
  styles: [
    `
      :host {
        display: grid;
        gap: 4px;
        min-width: 0;
      }
      img {
        max-width: 100%;
        max-height: 320px;
        border-radius: 12px;
      }
      audio {
        width: 100%;
      }
      a {
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class ReviewMedia {
  readonly path = input.required<string>();
  readonly image = input(false);
  readonly name = input.required<string>();
  private readonly files = inject(FileStorage);
  readonly blob = resource({
    params: () => this.path(),
    loader: async ({ params, abortSignal }) => {
      const blob = await this.files.get(params);
      abortSignal.throwIfAborted();
      return URL.createObjectURL(blob);
    },
  });
  pauseOthers(event: Event) {
    const player = event.target as HTMLAudioElement;
    player
      .closest('article,dialog')
      ?.querySelectorAll('audio')
      .forEach((a) => {
        if (a !== player) a.pause();
      });
  }
  constructor() {
    effect((cleanup) => {
      if (this.blob.hasValue()) {
        const url = this.blob.value();
        cleanup(() => URL.revokeObjectURL(url));
      }
    });
  }
}
