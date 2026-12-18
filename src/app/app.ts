import { AppUpdates } from './core/application/app-updates';
import { Settings } from './modules/settings/ui/settings';
import { Access, invitationToken } from './modules/groups/ui/access';
import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { StudyService } from './core/application/study.service';
import { QuestionsService } from './core/application/questions.service';
import { AudioPanel } from './modules/materials/ui/audio';
@Component({
  selector: 'app-root',
  host: { '(window:hashchange)': 'openInvitation()' },
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AudioPanel, Access, Settings],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  study = inject(StudyService);
  questions = inject(QuestionsService);
  theme = localStorage.getItem('kb-theme') || 'system';
  settings = false;
  updates = inject(AppUpdates);
  token = invitationToken();
  openInvitation() {
    // Following another /group#invite=... in the same tab only changes the fragment.
    const next = new URLSearchParams(location.hash.slice(1)).get('invite');
    if (next && next !== this.token) location.reload();
  }
  nav = [
    ['/', 'Сегодня', 'home'],
    ['/book', 'Учебник', 'book'],
    ['/train', 'Тренировка', 'clone'],
    ['/words', 'Словарь', 'list'],
    ['/mine', 'Моё', 'bookmark'],
  ];
  constructor() {
    document.documentElement.dataset['theme'] = this.theme;
  }
  changeTheme(theme: string) {
    this.theme = theme;
    document.documentElement.dataset['theme'] = theme;
    localStorage.setItem('kb-theme', theme);
  }
}
