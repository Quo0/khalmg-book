import { Component, computed, inject, input, output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { StudyService } from '../application/study.service';
import { CardReviewsService } from '../application/card-reviews.service';
import { QuestionsService } from '../application/questions.service';
import { Workspace } from '../application/workspace';
import { TeacherHelp } from '../application/teacher-help';
import type { GuideTopic } from '../domain/teacher-guide';
import { WorkspacePicker } from './workspace-picker';

interface NavItem {
  url: string;
  name: string;
  icon: string;
  short?: string;
  query?: Record<string, string | number>;
}
const book = { url: '/book', name: 'Учебник', icon: 'book' };
const training = { url: '/train', name: 'Тренировка', icon: 'clone' };
const words = { url: '/words', name: 'Словарь', icon: 'list' };
const student: NavItem[] = [
  { url: '/', name: 'Сегодня', icon: 'home' },
  book,
  training,
  words,
  { url: '/mine', name: 'Моё', icon: 'bookmark' },
];
const reviews = { name: 'Обращения', icon: 'flag' };
const teacher: NavItem[] = [
  { url: '/group', name: 'Группы', icon: 'users', query: { mode: 'teach' } },
  book,
  training,
  words,
  { url: '/materials', name: 'Материалы', icon: 'paperclip' },
  { ...reviews, url: '/card-reviews' },
];
const admin: NavItem[] = [
  { url: '/admin', name: 'Обзор', icon: 'th-large' },
  { url: '/admin', name: 'Пользователи', short: 'Люди', icon: 'user', query: { tab: 1 } },
  { url: '/admin', name: 'Группы', icon: 'users', query: { tab: 2 } },
  { url: '/admin', name: 'Приглашения', short: 'Ссылки', icon: 'link', query: { tab: 3 } },
  { url: '/admin', name: 'Журнал', icon: 'history', query: { tab: 4 } },
  { ...reviews, url: '/admin', query: { tab: 5 } },
];

@Component({
  selector: 'header[kbHeader]',
  imports: [RouterLink, WorkspacePicker],
  templateUrl: './app-header.html',
  styleUrl: './app-header.scss',
})
export class AppHeader {
  readonly study = inject(StudyService);
  readonly reviews = inject(CardReviewsService);
  readonly questions = inject(QuestionsService);
  readonly invitation = input.required<boolean>();
  readonly home = output<void>();
  readonly settings = output<void>();
  private readonly router = inject(Router);
  readonly workspace = inject(Workspace);
  readonly help = inject(TeacherHelp);
  private readonly url = computed(() => this.router.lastSuccessfulNavigation()?.finalUrl);
  private readonly page = computed(
    () => this.url()?.root.children['primary']?.segments[0]?.path ?? '',
  );
  readonly helpTopic = computed<GuideTopic | null>(() => {
    switch (this.page()) {
      case 'train':
      case 'exercise':
      case 'card-reviews':
        return 'remarks';
      case 'materials':
        return 'materials';
      case 'questions':
        return 'questions';
      case 'group':
        return this.help.groupTopic();
      default:
        return null;
    }
  });
  readonly multiple = computed(() => this.workspace.modes().length > 1 && !this.invitation());
  readonly unread = computed(
    () =>
      this.questions.unread()[this.workspace.mode()] +
      this.workspace.feedbackNotices().filter((n) => n.unread).length +
      this.workspace.notices().filter((n) => n.unread).length,
  );
  readonly nav = computed(() => ({ student, teacher, admin })[this.workspace.mode()]);
  readonly active = computed(() => {
    const url = this.url();
    if (!url) return -1;
    const page = this.page();
    if (this.workspace.admin()) {
      if (page !== 'admin') return 2;
      const tab = Number(url.queryParams['tab']);
      return admin[tab] ? tab : 0;
    }
    let section = '/' + page;
    if (['read', 'lesson', 'exercise', 'downloads'].includes(page)) section = '/book';
    if (['questions', 'group', 'assignment'].includes(page))
      section = this.workspace.teacher() ? '/group' : '/mine';
    if (page === 'materials' && this.workspace.student()) section = '/book';
    return this.nav().findIndex((n) => n.url === section);
  });
}
