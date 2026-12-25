import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Workspace } from '../../../core/application/workspace';
import { Remark } from '../../review/ui/remark';

@Component({
  imports: [RouterLink, Remark],
  template: ` <a class="link" routerLink="/lesson/1">← Урок 1</a>
    <h1>Эн или тер?</h1>
    <section class="box compact stack">
      @if (i < examples.length) {
        <div class="bar wrap">
          <small>{{ i + 1 }} из {{ examples.length }} · Указательные местоимения</small>
          @if (workspace.teacher()) {
            <kb-remark [lesson]="1" [detail]="context()" />
          }
        </div>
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
  readonly workspace = inject(Workspace);
  context() {
    const [prompt, key, word] = this.examples[this.i];
    return [
      `Самопроверка · Эн или тер? · № ${this.i + 1} · стр. 26`,
      prompt + ' · … ' + word,
      'Ответ по ключу · ' + key + ' ' + word,
      this.answer && 'Пробный ответ · ' + this.answer,
    ]
      .filter(Boolean)
      .join('\n');
  }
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
