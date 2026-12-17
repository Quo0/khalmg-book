import { DatePipe } from '@angular/common';
import { ClassroomService } from './core/application/classroom.service';
import { Invitation } from './core/domain/cloud';
import { Component, inject, signal, effect } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from './core/application/study.service';
import { AudioPanel } from './modules/materials/ui/audio';
@Component({
  selector: 'app-root',
  imports: [DatePipe, RouterOutlet, RouterLink, RouterLinkActive, FormsModule, AudioPanel],
  templateUrl: './app.html',
})
export class App {
  study = inject(StudyService);
  theme = signal(localStorage.getItem('kb-theme') || 'system');
  settings = false;
  email = '';
  pass = '';
  classroom = inject(ClassroomService);
  token = new URLSearchParams(location.hash.slice(1)).get('invite') || '';
  preview = signal<Pick<Invitation, 'role' | 'title' | 'invitedBy'> | null>(null);
  displayName = '';
  sent = signal(false);
  review() {
    void this.study.run(async () => this.preview.set(await this.classroom.preview(this.token)));
  }
  accept() {
    void this.study.run(() => this.classroom.accept(this.token));
  }
  rename() {
    void this.study.run(() => this.classroom.change({ action: 'rename', name: this.displayName }));
  }
  working = false;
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
  reset() {
    void this.study.run(async () => {
      if (!this.email.trim()) throw Error('Сначала укажите свою почту');
      await this.study.auth.reset(this.email.trim());
      this.sent.set(true);
      this.study.flash('Проверьте почту');
    });
  }
  async login() {
    this.working = true;
    await this.study.run(async () => {
      await this.study.auth.login(this.email.trim(), this.pass);
      location.reload();
    });
    this.working = false;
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
