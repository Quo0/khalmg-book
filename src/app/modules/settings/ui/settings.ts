import { Workspace } from '../../../core/application/workspace';
import {
  AfterViewInit,
  Component,
  ElementRef,
  inject,
  model,
  output,
  resource,
  viewChild,
} from '@angular/core';
import { PhotoCredits } from '../../training/ui/photo-credits';
import { InstallPrompt } from '../../../core/ui/install-prompt';
import { HelpLink } from '../../../core/ui/help-link';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AppUpdates } from '../../../core/application/app-updates';
import { StudyService } from '../../../core/application/study.service';
import { ClassroomService } from '../../../core/application/classroom.service';
import { bookCache, audioCache } from '../../../core/domain/device-files';

async function downloadsSize(owner: string, signal: AbortSignal) {
  let total = 0;
  if (!('caches' in window)) return '';
  const existing = await caches.keys();
  for (const name of [bookCache(owner), audioCache(owner)]) {
    if (!existing.includes(name)) continue;
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      if (signal.aborted) return '';
      const response = await cache.match(request);
      if (response) total += (await response.blob()).size;
    }
  }
  return (total / 1024 / 1024).toLocaleString('ru', { maximumFractionDigits: 1 }) + ' МБ';
}

@Component({
  selector: 'kb-settings',
  imports: [RouterLink, FormsModule, DatePipe, PhotoCredits, InstallPrompt, HelpLink],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings implements AfterViewInit {
  readonly workspace = inject(Workspace);
  readonly study = inject(StudyService);
  readonly classroom = inject(ClassroomService);
  readonly updates = inject(AppUpdates);
  readonly theme = model.required<string>();
  readonly themes = [
    { key: 'system', name: 'Системная', icon: 'desktop' },
    { key: 'light', name: 'Светлая', icon: 'sun' },
    { key: 'dark', name: 'Тёмная', icon: 'moon' },
  ];
  readonly closed = output<void>();
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  readonly size = resource({
    params: () => this.study.user()?.id,
    loader: ({ params, abortSignal }) => downloadsSize(params, abortSignal),
  });
  displayName = this.study.user()?.name ?? '';
  ngAfterViewInit() {
    this.dialog().nativeElement.showModal();
  }
  rename() {
    void this.study.run(() => this.classroom.change({ action: 'rename', name: this.displayName }));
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
