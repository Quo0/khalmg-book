import { NgTemplateOutlet } from '@angular/common';
import { Component, inject, input, resource, signal } from '@angular/core';
import type { Entry } from '../../books/domain/book';
import { CardPhotos } from '../application/card-photos';

@Component({
  selector: 'kb-card-photo',
  imports: [NgTemplateOutlet],
  templateUrl: './card-photo.html',
  styleUrl: './card-photo.scss',
})
export class CardPhoto {
  id = input.required<string>();
  entry = input.required<Entry>();
  private photos = inject(CardPhotos);
  failed = signal('');
  expanded = signal(false);
  scene = resource({
    params: () => this.id(),
    loader: ({ params }) => this.photos.load(params),
  });
}
