import { Component, inject, input, resource, signal } from '@angular/core';
import { CardPhotos } from '../application/card-photos';

@Component({
  selector: 'kb-card-photo',
  templateUrl: './card-photo.html',
  styleUrl: './card-photo.scss',
})
export class CardPhoto {
  id = input.required<string>();
  private photos = inject(CardPhotos);
  failed = signal('');
  scene = resource({
    params: () => this.id(),
    loader: ({ params }) => {
      this.photos.lastShown = params;
      return this.photos.load(params);
    },
  });
}
