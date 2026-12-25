import { Component, input } from '@angular/core';
import { colors } from '../../books/domain/colors';
import type { Color } from '../domain/lotus';

@Component({
  selector: 'kb-lotus-garden',
  templateUrl: './lotus-garden.html',
  styleUrl: './lotus-garden.scss',
})
export class LotusGarden {
  readonly petals = input.required<Color[]>();
  readonly colors = colors;
  readonly shades = colors.filter((c) => c.id !== 'color-name');
}
