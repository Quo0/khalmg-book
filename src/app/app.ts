import { DatePipe } from '@angular/common';
import { ClassroomService } from './core/application/classroom.service';
import { Access, invitationToken } from './modules/groups/ui/access';
import { Component, inject, signal, effect } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from './core/application/study.service';
import { AudioPanel } from './modules/materials/ui/audio';
@Component({
  selector: 'app-root',
  host: { '(window:hashchange)': 'openInvitation()' },
  imports: [DatePipe, RouterOutlet, RouterLink, RouterLinkActive, FormsModule, AudioPanel, Access],
  templateUrl: './app.html',
})
export class App {
  study = inject(StudyService);
  theme = signal(localStorage.getItem('kb-theme') || 'system');
  settings = false;
  classroom = inject(ClassroomService);
  token = invitationToken();
  displayName = '';
  openInvitation() {
    // Following another /group#invite=... in the same tab only changes the fragment.
    const next = new URLSearchParams(location.hash.slice(1)).get('invite');
    if (next && next !== this.token) location.reload();
  }
  rename() {
    void this.study.run(() => this.classroom.change({ action: 'rename', name: this.displayName }));
  }
  nav = [
    ['/', 'Сегодня', 'home'],
    ['/book', 'Учебник', 'book'],
    ['/train', 'Тренировка', 'clone'],
    ['/words', 'Словарь', 'list'],
    ['/mine', 'Моё', 'bookmark'],
  ];
  constructor() {
    effect(() => {
      document.documentElement.dataset['theme'] = this.theme();
      localStorage.setItem('kb-theme', this.theme());
    });
  }
  verifyEmail() {
    void this.study.run(async () => {
      await this.study.auth.verifyEmail();
      this.study.flash('Письмо отправлено. Подтвердите адрес по ссылке.');
    });
  }
  async logout() {
    await this.study.auth.logout();
    location.replace('/');
  }
  restore(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) void this.study.run(() => this.study.restore(f));
  }
}
