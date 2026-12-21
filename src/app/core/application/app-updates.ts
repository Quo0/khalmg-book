import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { UpdateDriver, UpdateNotice } from '../domain/pwa';

@Injectable({ providedIn: 'root' })
export class AppUpdates {
  private readonly driver = inject(UpdateDriver);
  readonly build = this.driver.build;
  readonly builtAt = Number(this.build.split('-')[0]);
  readonly commit = this.build.split('-')[1];
  readonly phase = signal<
    'idle' | 'checking' | 'downloading' | 'current' | 'failed' | 'unrecoverable' | 'ready'
  >('idle');
  readonly busy = computed(() => ['checking', 'downloading'].includes(this.phase()));
  readonly latest = signal('');
  private readonly dismissed = signal('');
  readonly available = computed(() => this.phase() === 'ready' || this.phase() === 'unrecoverable');
  readonly showBanner = computed(
    () => this.available() && this.dismissed() !== this.phase() + this.latest(),
  );
  private timer?: number;

  constructor() {
    if (!this.build) return;
    const unsubscribe = this.driver.listen((event) => this.handle(event));
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const resume = () => {
      if (!document.hidden) void this.check();
    };
    document.addEventListener('visibilitychange', resume, options);
    window.addEventListener(
      'pageshow',
      (event) => {
        if (event.persisted) void this.check();
      },
      options,
    );
    window.addEventListener(
      'online',
      async () => {
        await this.check();
        // Вкладка может получить online раньше, чем сеть появится у воркера.
        if (this.phase() === 'failed' && !listeners.signal.aborted)
          this.timer = window.setTimeout(() => void this.check(), 1000);
      },
      options,
    );
    const interval = window.setInterval(resume, 30 * 60 * 1000);
    inject(DestroyRef).onDestroy(() => {
      listeners.abort();
      unsubscribe();
      clearInterval(interval);
      clearTimeout(this.timer);
    });
    void this.check();
  }

  async check() {
    if (!this.build || this.busy() || this.available() || !navigator.onLine) return;
    this.phase.set('checking');
    this.timeout();
    try {
      await this.driver.check();
      if (this.phase() === 'checking') this.handle({ type: 'failed' });
    } catch {
      if (this.busy()) this.handle({ type: 'failed' });
    }
  }

  private timeout() {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.handle({ type: 'failed' }), 45000);
  }

  private handle(notice: UpdateNotice) {
    if (this.phase() === 'unrecoverable') return;
    if (this.phase() === 'ready' && notice.type !== 'installed' && notice.type !== 'unrecoverable')
      return;
    clearTimeout(this.timer);
    if (notice.type === 'installed') {
      this.latest.set(notice.build);
      this.phase.set(notice.build === this.build ? 'current' : 'ready');
    } else {
      this.phase.set(notice.type);
      if (notice.type === 'downloading') this.timeout();
    }
  }

  dismiss() {
    this.dismissed.set(this.phase() + this.latest());
  }
  apply() {
    if (!this.available() || !navigator.onLine) return;
    this.driver.reload(this.phase() === 'ready' ? this.latest() : undefined);
  }
}
