import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catalog, lessons } from '../../books/domain/book';
import { CardPhotos } from '../application/card-photos';

@Component({
  selector: 'kb-photo-credits',
  imports: [FormsModule],
  template: `
    <div class="stack">
      <select aria-label="Урок с фотографией" [(ngModel)]="lesson">
        @for (item of lessons; track item.id) {
          <option [ngValue]="item.lesson">Урок {{ item.lesson }}</option>
        }
      </select>
      <select aria-label="Слово на карточке" [(ngModel)]="id">
        @for (word of words(); track word.id) {
          <option [value]="word.id">{{ word.word }} · {{ word.ru }}</option>
        }
      </select>
      @if (scene.hasValue()) {
        @let art = scene.value();
        @for (pic of art.sources; track pic.page) {
          <p>
            {{ pic.credit }} ·
            <a [href]="pic.link" target="_blank" rel="noopener noreferrer">{{
              pic.license === 'Public domain' ? 'Общественное достояние' : pic.license
            }}</a><br />
            <a [href]="pic.page" target="_blank" rel="noopener noreferrer">{{ pic.name }}</a>
          </p>
        }
        <small
          >Wikimedia Commons · уменьшено и сжато в WebP{{
            art.level || art.layer || art.point
              ? ' · добавлена отметка'
              : art.parts || art.note
                ? ' · добавлена подпись'
                : ''
          }}</small
        >
      } @else if (scene.error()) {
        <button class="outline" (click)="scene.reload()">Загрузить сведения ещё раз</button>
      } @else {
        <small>Загружаем сведения…</small>
      }
    </div>
  `,
  styles: `
    a {
      color: var(--green);
      text-decoration: underline;
    }
    .stack {
      gap: 10px;
    }
  `,
})
export class PhotoCredits {
  private readonly photos = inject(CardPhotos);
  readonly lessons = lessons;
  readonly lesson = signal(
    catalog.find((entry) => entry.id === this.photos.lastShown)?.lesson ?? 1,
  );
  readonly words = computed(() => catalog.filter((entry) => entry.lesson === this.lesson()));
  readonly id = linkedSignal(() => {
    const words = this.words();
    return (words.find((entry) => entry.id === this.photos.lastShown) ?? words[0]).id;
  });
  readonly scene = resource({
    params: () => this.id(),
    loader: ({ params }) => this.photos.load(params),
  });
}
