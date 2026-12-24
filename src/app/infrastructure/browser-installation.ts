import { computed, signal } from '@angular/core';
import type { InstallationDriver, InstallResult, InstallState } from '../core/domain/installation';

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
interface InstallNavigator {
  standalone?: boolean;
  install?(app: { manifest: string; manifestId: string }): Promise<unknown>;
}

type Host = EventTarget & {
  navigator: object;
  matchMedia(query: string): EventTarget & { matches: boolean };
};

// Живёт всё время работы вкладки, включая ожидание config.json.
export class BrowserInstallation implements InstallationDriver {
  private readonly browser: InstallNavigator;
  private readonly event = signal<InstallEvent | null>(null);
  private readonly standalone = signal(false);
  private readonly installed = signal(false);
  private readonly pending = signal(false);
  private readonly native = signal(false);
  readonly state = computed<InstallState>(() => {
    if (this.standalone()) return 'standalone';
    if (this.installed()) return 'installed';
    if (this.pending()) return 'pending';
    return this.event() || this.native() ? 'ready' : 'manual';
  });

  constructor(host: Host = window) {
    this.browser = host.navigator as InstallNavigator;
    this.native.set(typeof this.browser.install === 'function');
    const mode = host.matchMedia('(display-mode: standalone)');
    const sync = () => this.standalone.set(mode.matches || !!this.browser.standalone);
    sync();
    mode.addEventListener('change', sync);
    host.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.event.set(event as InstallEvent);
    });
    host.addEventListener('appinstalled', () => {
      this.installed.set(true);
      this.event.set(null);
    });
  }

  async request(): Promise<InstallResult> {
    if (this.state() !== 'ready') return 'unavailable';
    const event = this.event();
    this.event.set(null);
    this.pending.set(true);
    try {
      if (event) {
        await event.prompt();
        return (await event.userChoice).outcome;
      }
      if (!this.browser.install) return 'unavailable';
      await this.browser.install({ manifest: '/manifest.webmanifest', manifestId: '/' });
      this.installed.set(true);
      return 'accepted';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'dismissed';
      if (!event) this.native.set(false);
      return 'unavailable';
    } finally {
      this.pending.set(false);
    }
  }
}
