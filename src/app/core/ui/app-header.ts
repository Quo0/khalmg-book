import { Component, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { StudyService } from '../application/study.service';
import { QuestionsService } from '../application/questions.service';

function section(url: string) {
  const page = url.split(/[?#]/)[0].split('/')[1];
  if (['read', 'lesson', 'exercise', 'materials', 'downloads'].includes(page)) return '/book';
  if (['questions', 'admin', 'group'].includes(page)) return '/mine';
  return '/' + page;
}

@Component({
  selector: 'header[kbHeader]',
  imports: [RouterLink],
  templateUrl: './app-header.html',
  styleUrl: './app-header.scss',
})
export class AppHeader {
  readonly study = inject(StudyService);
  readonly questions = inject(QuestionsService);
  readonly invitation = input.required<boolean>();
  readonly home = output<void>();
  readonly settings = output<void>();
  private readonly router = inject(Router);
  readonly active = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => section(event.urlAfterRedirects)),
    ),
    { initialValue: section(this.router.url) },
  );
  readonly nav = [
    ['/', 'Сегодня', 'home'],
    ['/book', 'Учебник', 'book'],
    ['/train', 'Тренировка', 'clone'],
    ['/words', 'Словарь', 'list'],
    ['/mine', 'Моё', 'bookmark'],
  ];
}
