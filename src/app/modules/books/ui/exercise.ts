import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  imports: [RouterLink],
  template: ` <a class="link" routerLink="/lesson/1">← Урок 1</a>
    <h1>Эн или тер?</h1>
    <section class="box compact stack">
      @if (i < examples.length) {
        <small>{{ i + 1 }} из {{ examples.length }} · Указательные местоимения</small>
        <h2>{{ examples[i][0] }}</h2>
        <p>{{ answer ? examples[i][1] : '…' }} {{ examples[i][2] }}</p>
        <div class="bar">
          <button class="outline grow" (click)="choose('Эн')" [disabled]="!!answer">Эн</button>
          <button class="outline grow" (click)="choose('Тер')" [disabled]="!!answer">Тер</button>
        </div>
        @if (answer) {
          <p>
            {{ answer === examples[i][1] ? 'Верно!' : 'Попробуйте ещё раз в конце упражнения.' }}
            {{
              examples[i][1] === 'Эн'
                ? 'Эн указывает на близкий предмет.'
                : 'Тер указывает на отдалённый предмет.'
            }}
          </p>
          <button class="primary" (click)="i = i + 1; answer = ''">Дальше</button>
        }
      } @else {
        <h2>Верно {{ score }} из {{ examples.length }}</h2>
        <button class="primary" (click)="score = 0; i = 0">Ещё раз</button>
      }
      <a class="link" routerLink="/read/26">Правило на стр. 26 ↗</a>
    </section>`,
})
export class Exercise {
  examples = [
    ['Это книга.', 'Эн', 'дегтр.'],
    ['То стол.', 'Тер', 'ширә.'],
    ['Это шапка.', 'Эн', 'махла.'],
    ['То книга.', 'Тер', 'дегтр.'],
  ];
  i = 0;
  score = 0;
  answer = '';
  choose(value: string) {
    if (this.answer) return;
    this.answer = value;
    if (value === this.examples[this.i][1]) this.score++;
  }
}
