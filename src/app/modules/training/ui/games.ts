import type { Route } from '@angular/router';

export interface MiniGame {
  path: string;
  title: string;
  icon: string;
  loadComponent: NonNullable<Route['loadComponent']>;
}

export const lotus: MiniGame = {
  path: 'lotus',
  title: 'Цветной лотос',
  icon: '/lotus.svg',
  loadComponent: () => import('./lotus').then((m) => m.Lotus),
};

// Этот список задаёт и порядок ссылок в тренировке, и дочерние маршруты.
export const games: MiniGame[] = [
  lotus,
  {
    path: 'antonyms',
    title: 'Антонимы',
    icon: '/antonyms.svg',
    loadComponent: () => import('./antonyms').then((m) => m.Antonyms),
  },
];
