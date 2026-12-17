import { inject, Injectable } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { UpdateDriver, UpdateNotice } from '../core/domain/pwa';

@Injectable()
export class AngularUpdates implements UpdateDriver {
  private readonly sw = inject(SwUpdate);
  readonly build = document.querySelector<HTMLMetaElement>('meta[name="kb-build"]')?.content ?? '';
  private notify?: (notice: UpdateNotice) => void;

  listen(notify: (notice: UpdateNotice) => void) {
    this.notify = notify;
    const versions = this.sw.versionUpdates.subscribe((event) => {
      switch (event.type) {
        case 'VERSION_DETECTED':
          notify({ type: 'downloading' });
          break;
        case 'VERSION_INSTALLATION_FAILED':
          notify({ type: 'failed' });
          break;
        case 'VERSION_READY':
          this.installed(event.latestVersion.appData);
          break;
        case 'NO_NEW_VERSION_DETECTED':
          // Another tab (or a suspended mobile client) may have missed VERSION_READY.
          this.installed(event.version.appData);
      }
    });
    const broken = this.sw.unrecoverable.subscribe(() => notify({ type: 'unrecoverable' }));
    return () => {
      this.notify = undefined;
      versions.unsubscribe();
      broken.unsubscribe();
    };
  }

  private installed(data: unknown) {
    const build = (data as { build?: string } | undefined)?.build;
    if (typeof build === 'string' && /^\d{13}-(?:[a-f0-9]{7,40}|local)$/.test(build))
      this.notify?.({ type: 'installed', build });
    else this.notify?.({ type: 'failed' });
  }

  async check() {
    if (this.sw.isEnabled && navigator.serviceWorker.controller) {
      // Only a worker event confirms success. A false result can also mean a 504.
      await this.sw.checkForUpdate();
      return;
    }
    const response = await fetch('/ngsw.json?ngsw-bypass=' + Date.now(), {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw Error();
    const manifest = await response.json();
    if (this.sw.isEnabled && navigator.serviceWorker.controller) {
      await this.sw.checkForUpdate();
    } else {
      this.installed(manifest.appData);
    }
  }
}
