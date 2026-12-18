import { Component, inject, input, resource } from '@angular/core';
import { DocumentRenderer, Entry } from '../domain/book';
@Component({
  selector: 'kb-scan',
  template: `
    @if (image.isLoading()) {
      <span class="muted">Открываем страницу…</span>
    } @else if (image.error()) {
      <button class="outline" (click)="image.reload()">Загрузить страницу ещё раз</button>
    } @else if (image.hasValue()) {
      <img
        class="scan"
        [class.answer]="side() === 'all'"
        [src]="image.value()"
        [alt]="'Слово № ' + entry().number + ', стр. ' + entry().page"
      />
    }
  `,
})
export class Scan {
  entry = input.required<Entry>();
  side = input<'k' | 'r' | 'all'>('all');
  private renderer = inject(DocumentRenderer);
  image = resource({
    params: () => ({ word: this.entry(), side: this.side() }),
    loader: ({ params }) =>
      this.renderer.render(params.word.page, 2325, params.word.crop, params.side),
  });
}
