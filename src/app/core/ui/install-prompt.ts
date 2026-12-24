import { Component, inject, input, signal } from '@angular/core';
import { Installation } from '../application/installation';

function device() {
  if (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  )
    return 'ios';
  return /Android/i.test(navigator.userAgent) ? 'android' : 'other';
}

@Component({
  selector: 'kb-install-prompt',
  templateUrl: './install-prompt.html',
  styleUrl: './install-prompt.scss',
})
export class InstallPrompt {
  readonly placement = input.required<'home' | 'settings'>();
  readonly app = inject(Installation);
  readonly mobile =
    device() !== 'other' || matchMedia('(pointer: coarse) and (max-width: 900px)').matches;
  readonly platform = signal<string>(device());
  readonly expanded = signal(false);
  readonly failed = signal(false);
  readonly copyStatus = signal('');

  async install() {
    if (this.app.state() !== 'ready') return;
    this.failed.set(false);
    if ((await this.app.install()) === 'unavailable') {
      this.failed.set(true);
      this.expanded.set(true);
    }
  }

  async copy(field: HTMLInputElement) {
    try {
      await navigator.clipboard.writeText(this.app.address);
      this.copyStatus.set('Адрес скопирован');
    } catch {
      field.focus();
      field.select();
      this.copyStatus.set('Скопируйте выделенный адрес');
    }
  }
}
