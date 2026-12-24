import { computed, Injectable, OnDestroy, signal } from '@angular/core';

// One recorder per editor. Closing the editor also cancels a pending permission request.
@Injectable()
export class VoiceRecorder implements OnDestroy {
  private session?: AbortController;
  private recorder?: MediaRecorder;
  readonly phase = signal<'idle' | 'requesting' | 'recording' | 'finishing'>('idle');
  readonly busy = computed(() => this.phase() !== 'idle');
  readonly seconds = signal(0);

  async start(limit = Infinity, audioBitsPerSecond?: number): Promise<File | null> {
    if (this.busy()) return null;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined')
      throw Error('Запись недоступна. Откройте приложение по HTTPS или загрузите аудиофайл.');
    const session = (this.session = new AbortController());
    this.phase.set('requesting');
    this.seconds.set(0);
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (session.signal.aborted) return null;
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(
        (type) => MediaRecorder.isTypeSupported(type),
      );
      const recorder = (this.recorder = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond,
      }));
      const parts: Blob[] = [];
      let bytes = 0;
      await new Promise<void>((resolve, reject) => {
        session.signal.onabort = () => resolve();
        recorder.ondataavailable = ({ data }) => {
          if (!data.size) return;
          bytes += data.size;
          parts.push(data);
          if (bytes >= limit * 0.96 && recorder.state === 'recording') recorder.stop();
        };
        recorder.onstop = () => resolve();
        recorder.onerror = () => reject(Error());
        recorder.start(1000);
        const start = Date.now();
        timer = window.setInterval(
          () => this.seconds.set(Math.floor((Date.now() - start) / 1000)),
          1000,
        );
        this.phase.set('recording');
      });
      if (session.signal.aborted) return null;
      const type = (recorder.mimeType || parts[0]?.type || mimeType || '').split(';')[0];
      const ext = type === 'audio/mp4' ? 'm4a' : type.split('/')[1];
      return new File(parts, 'Запись.' + ext, { type });
    } catch (e) {
      if (session.signal.aborted) return null;
      if (e instanceof DOMException && e.name === 'NotAllowedError')
        throw Error('Разрешите доступ к микрофону в настройках сайта или загрузите аудиофайл.');
      throw Error('Не удалось записать звук. Проверьте микрофон или выберите аудиофайл.');
    } finally {
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
      if (this.session === session) this.reset();
    }
  }

  stop() {
    if (this.recorder?.state === 'recording') {
      this.phase.set('finishing');
      this.recorder.stop();
    }
  }

  cancel() {
    this.session?.abort();
    this.stop();
    this.reset();
  }

  private reset() {
    this.session = this.recorder = undefined;
    this.phase.set('idle');
  }

  ngOnDestroy() {
    this.cancel();
  }
}
