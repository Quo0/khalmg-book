import { isDevMode } from '@angular/core';
import { OfflineShell } from '../domain/book';

interface Manifest {
  appData?: { build?: string };
  assetGroups: { name: string; installMode: string; urls: string[] }[];
}

// Проверка оболочки и фоновая подготовка фотографий разделяют один запрос.
// Внутренние кэши меняет только Angular, здесь мы их читаем.
export class AngularOfflineShell implements OfflineShell {
  private pending?: Promise<boolean>;

  ready() {
    return (this.pending ??= this.prepare().finally(() => {
      this.pending = undefined;
    }));
  }

  private async prepare(): Promise<boolean> {
    if (isDevMode() || !('serviceWorker' in navigator) || !('caches' in window)) return false;
    const start = Date.now();
    while (Date.now() - start < 30000) {
      if (navigator.serviceWorker.controller) {
        const missing = await this.missingPhotos();
        if (missing) {
          if (!missing.length) return true;
          if (!navigator.onLine) return false;
          // Запросы к lazy-группе идут уже после запуска приложения.
          // Не задерживаем переходы между страницами в ожидании всего набора фото.
          const download = async () => {
            while (missing.length && navigator.onLine) {
              const url = missing.shift()!;
              try {
                const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
                await response.body?.cancel();
              } catch {
                // Проверяем фактический кэш ниже. При возврате сети повторим попытку.
              }
            }
          };
          await Promise.all(Array.from({ length: 3 }, download));
          return (await this.missingPhotos())?.length === 0;
        }
      }
      if (!navigator.onLine) return false;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    return false;
  }

  // undefined — кэш оболочки ещё не готов или структура хранилища неизвестна.
  // При ожидающем обновлении проверяем версию открытой вкладки.
  private async missingPhotos(): Promise<string[] | undefined> {
    try {
      const prefix = 'ngsw:/:';
      const manifests = await caches.match('/manifests', { cacheName: prefix + 'db:control' });
      const build = document.querySelector<HTMLMetaElement>('meta[name="kb-build"]')?.content;
      if (!manifests || !build) return;
      const versions: Record<string, Manifest> = await manifests.json();
      const version = Object.keys(versions).find((key) => versions[key].appData?.build === build);
      if (!version) return;
      const groups = versions[version].assetGroups;
      const photos = groups.find((g) => g.name === 'card-photos');
      if (!photos?.urls.length || !groups.some((g) => g.name === 'app')) return;
      const names = await caches.keys();
      const missing = async (group: Manifest['assetGroups'][number]) => {
        const name = prefix + version + ':assets:' + group.name + ':cache';
        if (!names.includes(name)) return group.urls.slice();
        const urls = new Set(
          (await (await caches.open(name)).keys()).map((q) => new URL(q.url).pathname),
        );
        return group.urls.filter((url) => !urls.has(url));
      };
      for (const group of groups) {
        if (group.installMode === 'prefetch' && (await missing(group)).length) return;
      }
      if (!photos.urls.every((url) => /^\/card-photos\/[a-z]\.json$/.test(url))) return;
      return missing(photos);
    } catch {
      return;
    }
  }
}
