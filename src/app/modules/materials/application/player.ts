import { Injectable, inject, signal } from '@angular/core';
import { StudyService } from '../../../core/application/study.service';
import { FileStorage, Material } from '../../../core/domain/cloud';
@Injectable({ providedIn: 'root' })
export class Player {
  private study = inject(StudyService);
  private store = inject(FileStorage);
  private audio = new Audio();
  private url = '';
  private recorder?: MediaRecorder;
  title = signal('');
  key = signal('');
  time = signal(0);
  duration = signal(0);
  playing = signal(false);
  rate = signal(1);
  recording = signal(false);
  a = signal<number | null>(null);
  b = signal<number | null>(null);
  names = signal<string[]>([]);
  constructor() {
    this.audio.ontimeupdate = () => {
      this.time.set(this.audio.currentTime);
      if (this.b() != null && this.audio.currentTime >= this.b()!)
        this.audio.currentTime = this.a() ?? 0;
    };
    this.audio.onloadedmetadata = () => this.duration.set(this.audio.duration);
    this.audio.onpause = () => this.playing.set(false);
    this.audio.onplay = () => this.playing.set(true);
    this.audio.onerror = () => {
      if (this.title()) this.study.flash('Этот формат не поддерживается');
    };
  }
  private cache() {
    return caches.open('khalmg-audio-' + this.study.user()!.id);
  }
  async refresh() {
    this.names.set(
      (await (await this.cache()).keys()).map((q) => decodeURIComponent(q.url.split('/').pop()!)),
    );
  }
  async add(file: Blob, name: string) {
    await (await this.cache()).put('/personal/' + encodeURIComponent(name), new Response(file));
    await this.refresh();
  }
  async remove(name: string) {
    if (this.key() === name) this.stop();
    await (await this.cache()).delete('/personal/' + encodeURIComponent(name));
    await this.refresh();
  }
  async open(name: string) {
    const result = await (await this.cache()).match('/personal/' + encodeURIComponent(name));
    if (!result) throw Error('Файл недоступен');
    await this.play(await result.blob(), name, name);
  }
  async material(m: Material) {
    if (!m.path) return;
    const file = await this.store.get(m.path);
    if (m.mime.startsWith('audio/')) {
      await this.add(file, m.title + ' · ' + m.id.slice(0, 5));
      await this.play(file, m.title, m.title + ' · ' + m.id.slice(0, 5));
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = m.title;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
  }
  async play(file: Blob, name: string, key: string) {
    this.stop();
    this.title.set(name);
    this.key.set(key);
    this.url = URL.createObjectURL(file);
    this.audio.src = this.url;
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
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    URL.revokeObjectURL(this.url);
    this.time.set(0);
    this.duration.set(0);
    this.title.set('');
    this.a.set(null);
    this.b.set(null);
  }
  async record() {
    if (this.recording()) {
      this.recorder?.stop();
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    try {
      const recorder = new MediaRecorder(stream);
      this.recorder = recorder;
      const parts: Blob[] = [];
      recorder.ondataavailable = (e) => parts.push(e.data);
      recorder.onstop = () => {
        this.recording.set(false);
        stream.getTracks().forEach((t) => t.stop());
        void this.study.run(() =>
          this.add(
            new Blob(parts, { type: recorder.mimeType }),
            'Запись ' + new Date().toLocaleString('ru'),
          ),
        );
      };
      recorder.start();
      this.recording.set(true);
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop());
      throw e;
    }
  }
}
