import { isDevMode } from '@angular/core';
import { OfflineShell } from '../domain/book';

interface Manifest {
  assetGroups: { name: string; installMode: string; urls: string[] }[];
}

// The Angular worker can be active while prefetch is still running. Inspect its
// installed manifest read-only. Unknown storage layouts must fail closed.
export class AngularOfflineShell implements OfflineShell {
  async ready(): Promise<boolean> {
    if (isDevMode() || !('serviceWorker' in navigator) || !('caches' in window)) return false;
    const start = Date.now();
    while (Date.now() - start < 30000) {
      if (navigator.serviceWorker.controller && (await this.isCached())) return true;
      if (!navigator.onLine) return false;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    return false;
  }
  private async isCached() {
    try {
      const names = await caches.keys();
      const prefix = 'ngsw:/:';
      const control = prefix + 'db:control';
      if (!names.includes(control)) return false;
      const latest = await caches.match('/latest', { cacheName: control });
      const manifests = await caches.match('/manifests', { cacheName: control });
      if (!latest || !manifests) return false;
      const version = (await latest.json()).latest;
      const manifest: Manifest = (await manifests.json())[version];
      const groups = manifest.assetGroups.filter((g) => g.installMode === 'prefetch');
      if (!groups.length) return false;
      for (const group of groups) {
        const name = prefix + version + ':assets:' + group.name + ':cache';
        if (!names.includes(name)) return false;
        const urls = new Set(
          (await (await caches.open(name)).keys()).map((q) => new URL(q.url).pathname),
        );
        if (!group.urls.every((url) => urls.has(url))) return false;
      }
      return true;
    } catch {
      return false;
    }
  }
}
