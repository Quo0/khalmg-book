import { Component, inject, signal, effect } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from './core/application/study.service';
import { AudioPanel } from './modules/materials/ui/audio';
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule, AudioPanel],
  templateUrl: './app.html',
})
export class App {
  study = inject(StudyService);
  theme = signal(localStorage.getItem('kb-theme') || 'system');
  settings = false;
  email = '';
  pass = '';
  register = false;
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
      await this.study.auth.reset(this.email.trim());
      this.study.flash('Проверьте почту');
    });
  }
  async login() {
    this.working = true;
    await this.study.run(async () => {
      await this.study.auth.login(this.email.trim(), this.pass, this.register);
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
