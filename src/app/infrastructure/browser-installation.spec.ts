import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { BrowserInstallation } from './browser-installation';

function setup(
  options: { standalone?: boolean; install?: () => Promise<unknown> } = {},
  standalone = false,
) {
  const media = Object.assign(new EventTarget(), { matches: standalone });
  const host = Object.assign(new EventTarget(), { navigator: options, matchMedia: () => media });
  const driver = new BrowserInstallation(host);
  const offer = (outcome: string) => {
    const prompt = vi.fn().mockResolvedValue(undefined);
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome }),
    });
    host.dispatchEvent(event);
    return event;
  };
  return { driver, host, offer, media };
}

describe('Установка в браузере', () => {
  it('хранит событие до первого нажатия, повтор возможен только с новым событием', async () => {
    const { driver, offer } = setup();
    expect(driver.state()).toBe('manual');
    const event = offer('dismissed');
    expect(event.defaultPrevented).toBe(true);
    expect(driver.state()).toBe('ready');
    expect(event.prompt).not.toHaveBeenCalled();
    const result = driver.request();
    expect(driver.state()).toBe('pending');
    expect(await driver.request()).toBe('unavailable');
    expect(await result).toBe('dismissed');
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(driver.state()).toBe('manual');
    offer('accepted');
    expect(await driver.request()).toBe('accepted');
    expect(driver.state()).not.toBe('standalone');
  });

  it('сохраняет подтверждение установки при поздней ошибке и смене режима', async () => {
    const { driver, host, offer, media } = setup();
    offer('dismissed').prompt.mockRejectedValue(new Error());
    const pending = driver.request();
    host.dispatchEvent(new Event('appinstalled'));
    await pending;
    expect(driver.state()).toBe('installed');
    media.matches = true;
    media.dispatchEvent(new Event('change'));
    expect(driver.state()).toBe('standalone');
    expect(setup({ standalone: true }).driver.state()).toBe('standalone');
    expect(setup({}, true).driver.state()).toBe('standalone');
    expect(await driver.request()).toBe('unavailable');
  });

  it('предпочитает сохранённый запрос, запрашивает установку только своего манифеста', async () => {
    const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
    const install = vi.fn().mockResolvedValue({});
    const { driver, offer } = setup({ install });
    expect(driver.state()).toBe('ready');
    offer('dismissed');
    await driver.request();
    expect(install).not.toHaveBeenCalled();
    expect(await driver.request()).toBe('accepted');
    expect(install).toHaveBeenCalledWith({
      manifest: '/manifest.webmanifest',
      manifestId: manifest.id ?? manifest.start_url,
    });
    expect(driver.state()).toBe('installed');
  });
  it('отличает отмену от ошибки и предлагает ручные шаги при сбое', async () => {
    const install = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('', 'AbortError'))
      .mockRejectedValueOnce(new TypeError());
    const { driver, offer } = setup({ install });
    expect(await driver.request()).toBe('dismissed');
    expect(await driver.request()).toBe('unavailable');
    expect(driver.state()).toBe('manual');
    offer('accepted').prompt.mockRejectedValue(new DOMException('', 'AbortError'));
    expect(await driver.request()).toBe('dismissed');
  });
});
