import { Injector, runInInjectionContext, signal } from '@angular/core';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { InstallationDriver, type InstallState } from '../domain/installation';
import { Installation } from './installation';
import { AppUpdates } from './app-updates';

const state = signal<InstallState>('manual');
const update = signal(false);
const request = vi.fn();
function create() {
  const injector = Injector.create({
    providers: [
      { provide: InstallationDriver, useValue: { state, request } },
      { provide: AppUpdates, useValue: { showBanner: update } },
    ],
  });
  return runInInjectionContext(injector, () => new Installation());
}
beforeEach(() => {
  vi.stubGlobal('window', new EventTarget());
});
afterEach(() => {
  state.set('manual');
  update.set(false);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe('Предложение установки', () => {
  it('учитывает выбор «Позже» в соседней вкладке и очистку хранилища', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) });
    const service = create();
    const key = 'kb-install-later-until';
    expect(service.showOffer()).toBe(true);
    data.set(key, String(Date.now() + 86400000));
    window.dispatchEvent(Object.assign(new Event('storage'), { key }));
    expect(service.showOffer()).toBe(false);
    data.clear();
    window.dispatchEvent(Object.assign(new Event('storage'), { key: null }));
    expect(service.showOffer()).toBe(true);
  });
  it('откладывает предложение в этом браузере ровно на 30 суток, сохраняя доступ из настроек', async () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k),
      setItem: (k: string, v: string) => data.set(k, v),
    });
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);
    const service = create();
    service.later();
    const end = now + 30 * 86400000;
    expect([...data.values()]).toEqual([String(end)]);
    vi.setSystemTime(end - 1);
    expect(create().showOffer()).toBe(false);
    vi.setSystemTime(end);
    expect(service.showOffer()).toBe(true);
    state.set('ready');
    request.mockResolvedValueOnce('dismissed');
    await service.install();
    expect(service.showOffer()).toBe(false);
    request.mockResolvedValueOnce('accepted');
    expect(await service.install()).toBe('accepted');
  });
  it('не перекрывает обновления, не зависит от разрешения записи, не копирует приглашение', () => {
    vi.stubGlobal('location', new URL('https://example.test/group?code=private#invite=secret'));
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw Error('Full');
      },
    });
    const service = create();
    expect(service.address).toBe('https://example.test/');
    update.set(true);
    expect(service.showOffer()).toBe(false);
    update.set(false);
    expect(service.showOffer()).toBe(true);
    state.set('standalone');
    expect(service.showOffer()).toBe(false);
    state.set('installed');
    expect(service.showOffer()).toBe(false);
    state.set('manual');
    service.later();
    expect(service.showOffer()).toBe(false);
  });
});
