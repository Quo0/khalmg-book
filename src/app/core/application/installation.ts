import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent } from 'rxjs';
import { InstallationDriver } from '../domain/installation';
import { AppUpdates } from './app-updates';

const key = 'kb-install-later-until';
function readUntil() {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}

@Injectable({ providedIn: 'root' })
export class Installation {
  private readonly driver = inject(InstallationDriver);
  private readonly updates = inject(AppUpdates);
  private readonly until = signal(readUntil());
  readonly state = this.driver.state;

  constructor() {
    fromEvent<StorageEvent>(window, 'storage')
      .pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event.key === key || event.key === null) this.until.set(readUntil());
      });
  }

  get address() {
    return new URL('/', location.origin).href;
  }

  showOffer() {
    return (
      this.state() !== 'standalone' &&
      this.state() !== 'installed' &&
      !this.updates.showBanner() &&
      this.until() <= Date.now()
    );
  }

  later() {
    const until = Date.now() + 30 * 86400000;
    this.until.set(until);
    try {
      localStorage.setItem(key, String(until));
    } catch {
      // Достаточно скрыть предложение в текущей вкладке.
    }
  }

  async install() {
    const result = await this.driver.request();
    if (result !== 'unavailable') this.later();
    return result;
  }
}
