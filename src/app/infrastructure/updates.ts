import { inject, Injectable } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { UpdateDriver, UpdateNotice } from '../core/domain/pwa';

const currentBuild = () =>
  document.querySelector<HTMLMetaElement>('meta[name="kb-build"]')?.content ?? '';

function fromServer(url: URL) {
  url.searchParams.set('ngsw-bypass', 'kb-' + Date.now());
  location.replace(url);
}

// До запуска роутера проверяем, какой документ действительно отдал воркер.
export function prepareStartup() {
  const url = new URL(location.href);
  const target = url.searchParams.get('kb-update');
  if (target) {
    url.searchParams.delete('kb-update');
    if (target !== currentBuild() && navigator.onLine) {
      // Повторный запрос не содержит цели, поэтому зациклиться не может.
      fromServer(url);
      return false;
    }
  } else if (url.searchParams.get('ngsw-bypass')?.startsWith('kb-')) {
    url.searchParams.delete('ngsw-bypass');
  } else return true;
  history.replaceState(history.state, '', url);
  return true;
}

@Injectable()
export class AngularUpdates implements UpdateDriver {
  private readonly sw = inject(SwUpdate);
  readonly build = currentBuild();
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

  reload(target?: string) {
    const url = new URL(location.href);
    if (!target || !this.sw.isEnabled || !navigator.serviceWorker.controller)
      return fromServer(url);
    // Скачанная сборка доступна, даже если сервер уже не отвечает.
    url.searchParams.set('kb-update', target);
    location.replace(url);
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
