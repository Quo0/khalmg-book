import type { Signal } from '@angular/core';

export type InstallState = 'manual' | 'ready' | 'pending' | 'installed' | 'standalone';
export type InstallResult = 'accepted' | 'dismissed' | 'unavailable';

export abstract class InstallationDriver {
  abstract readonly state: Signal<InstallState>;
  abstract request(): Promise<InstallResult>;
}
