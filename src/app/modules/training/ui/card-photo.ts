import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { colors } from '../../books/domain/colors';
import { CardPhotos } from '../application/card-photos';

@Component({
  selector: 'kb-card-photo',
  templateUrl: './card-photo.html',
  styleUrl: './card-photo.scss',
})
export class CardPhoto {
  id = input.required<string>();
  readonly thumbnail = input(false);
  private photos = inject(CardPhotos);
  failed = signal('');
  readonly swatch = computed(() => colors.find((color) => color.id === this.id()));
  scene = resource({
    params: () => (this.swatch() ? undefined : this.id()),
    loader: ({ params }) => {
      if (!this.thumbnail()) this.photos.lastShown = params;
      return this.photos.load(params);
    },
  });
}
