import { Injectable, inject, signal } from '@angular/core';
import { StudyService } from '../../../core/application/study.service';
import { audioCache } from '../../../core/domain/device-files';
import { FileStorage, Material } from '../../../core/domain/cloud';
@Injectable({ providedIn: 'root' })
export class Player {
  private study = inject(StudyService);
  private store = inject(FileStorage);
  private audio = new Audio();
  private url = '';
  private playback = 0;
  readonly cachedWords = signal(new Set<string>());
  title = signal('');
  key = signal('');
  time = signal(0);
  duration = signal(0);
  playing = signal(false);
  rate = signal(1);
  a = signal<number | null>(null);
  b = signal<number | null>(null);
  names = signal<string[]>([]);
  constructor() {
    this.audio.ontimeupdate = () => {
      this.time.set(this.audio.currentTime);
      if (this.b() != null && this.audio.currentTime >= this.b()!)
        this.audio.currentTime = this.a() ?? 0;
    };
    this.audio.ondurationchange = () =>
      this.duration.set(Number.isFinite(this.audio.duration) ? this.audio.duration : 0);
    this.audio.onpause = () => this.playing.set(false);
    this.audio.onplay = () => this.playing.set(true);
    this.audio.onerror = () => {
      if (this.title()) this.study.flash('Этот формат не поддерживается');
    };
  }
  private async cache() {
    return caches.open(audioCache(this.study.user()!.id));
  }
  async refresh() {
    const paths = (await (await this.cache()).keys()).map((q) => new URL(q.url).pathname.slice(1));
    this.names.set(
      paths.filter((p) => p.startsWith('personal/')).map((p) => decodeURIComponent(p.slice(9))),
    );
    this.cachedWords.set(
      new Set(paths.filter((p) => p.startsWith('wordAudio/') || p.startsWith('bookAudio/'))),
    );
  }
  async add(file: Blob, name: string, source?: string) {
    const response = new Response(file);
    if (source) response.headers.set('X-Material', encodeURIComponent(source));
    await (await this.cache()).put('/personal/' + encodeURIComponent(name), response);
    await this.refresh();
  }
  async remove(name: string) {
    if (this.key() === name) this.stop();
    await (await this.cache()).delete('/personal/' + encodeURIComponent(name));
    await this.refresh();
  }
  async open(name: string) {
    this.stop();
    const request = this.playback;
    this.key.set(name);
    const result = await (await this.cache()).match('/personal/' + encodeURIComponent(name));
    if (!result) throw Error('Файл недоступен');
    const file = await result.blob();
    if (request === this.playback) await this.play(file, name, name);
  }
  async pronunciation(path: string, title: string) {
    if (this.key() === path && this.title()) return this.toggle();
    this.stop();
    const request = this.playback;
    this.key.set(path);
    const cache = await this.cache().catch(() => undefined);
    const saved = await cache?.match('/' + path).catch(() => undefined);
    if (request !== this.playback) return;
    try {
      const file = saved ? await saved.blob() : await this.store.get(path);
      if (request !== this.playback) return;
      if (!saved && cache) {
        try {
          await cache.put('/' + path, new Response(file));
          this.cachedWords.update((paths) => new Set(paths).add(path));
        } catch {
          this.study.flash('Запись откроется без сохранения на устройстве');
        }
      }
      if (request === this.playback) await this.play(file, title, path);
    } catch {
      if (this.key() !== path) return;
      this.stop();
      throw Error('Не удалось воспроизвести запись. Проверьте подключение и доступ к группе.');
    }
  }
  async removePronunciations(paths: string[]) {
    const cache = await this.cache();
    await Promise.all(paths.map((path) => cache.delete('/' + path)));
    this.cachedWords.update((saved) => {
      const current = new Set(saved);
      for (const path of paths) current.delete(path);
      return current;
    });
  }
  materialKey(m: Material) {
    return m.title + ' · ' + m.id.slice(0, 5);
  }
  async material(m: Material) {
    const key = this.materialKey(m);
    if (this.key() === key) return this.toggle();
    const cached = await this.cache()
      .then((cache) => cache.match('/personal/' + encodeURIComponent(key)))
      .catch(() => undefined);
    const saved = cached?.headers.get('X-Material') === encodeURIComponent(m.path);
    const file = saved ? await cached!.blob() : await this.store.get(m.path);
    if (!saved)
      await this.add(file, key, m.path).catch(() =>
        this.study.flash('Запись откроется без сохранения на устройстве'),
      );
    await this.play(file, m.title, key);
  }
  async play(file: Blob | string, name: string, key: string) {
    this.stop();
    this.title.set(name);
    this.key.set(key);
    // Для записей учебника браузер может запросить только нужную часть файла.
    if (typeof file === 'string') this.audio.src = file;
    else {
      this.url = URL.createObjectURL(file);
      this.audio.src = this.url;
    }
    this.speed(this.rate());
    await this.audio.play();
  }
  toggle() {
    if (this.audio.paused) void this.audio.play().catch((e) => this.study.fail(e));
    else this.audio.pause();
  }
  seek(value: number) {
    this.audio.currentTime = Math.max(0, Math.min(this.duration(), value));
  }
  speed(rate: number) {
    this.audio.playbackRate = rate;
    this.rate.set(rate);
  }
  loop() {
    if (this.a() == null) this.a.set(this.time());
    else if (this.b() == null && this.time() > this.a()! + 0.2) {
      this.b.set(this.time());
      this.seek(this.a()!);
    } else {
      this.a.set(null);
      this.b.set(null);
    }
  }
  stop() {
    this.playback++;
    this.audio.pause();
    this.playing.set(false);
    this.audio.removeAttribute('src');
    this.audio.load();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = '';
    this.time.set(0);
    this.duration.set(0);
    this.title.set('');
    this.key.set('');
    this.a.set(null);
    this.b.set(null);
  }
}
