import {
  Component,
  effect,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  viewChild,
  ElementRef,
} from '@angular/core';
import { VoiceRecorder } from '../../materials/application/voice-recorder';

const limit = 512 * 1024;

@Component({
  selector: 'kb-audio-answer',
  template: `
    @if (url(); as src) {
      <audio
        #player
        controls
        [src]="src"
        [attr.aria-label]="'Аудиоответ ' + number()"
        (error)="error.set('Не удалось воспроизвести запись в этом браузере.')"
      ></audio>
    }
    @if (editable()) {
      @if (recording()) {
        <div class="bar wrap">
          @if (recorder.phase() === 'recording') {
            <button class="primary" (click)="recorder.stop()">
              <i class="pi pi-stop" aria-hidden="true"></i>Остановить запись
            </button>
            <span>{{ recorder.seconds() }} с</span>
          } @else {
            <small role="status">{{
              recorder.phase() === 'requesting'
                ? 'Разрешите доступ к микрофону…'
                : 'Готовим запись…'
            }}</small>
          }
          <button class="link" (click)="cancel()">Отменить</button>
        </div>
      } @else {
        <div class="options">
          <button
            #recordButton
            class="outline"
            [disabled]="disabled() || recorder.busy()"
            (click)="record()"
          >
            <i class="pi pi-microphone" aria-hidden="true"></i
            >{{ clip() ? 'Перезаписать' : 'Записать ответ' }}
          </button>
          <input
            #file
            type="file"
            hidden
            accept="audio/webm,audio/ogg,audio/mp4,audio/mpeg,audio/wav,.m4a,.wav"
            (change)="select(file.files?.[0]); file.value = ''"
          />
          <button class="link" [disabled]="disabled() || recorder.busy()" (click)="file.click()">
            Выбрать файл
          </button>
          @if (clip()) {
            <button
              class="link"
              [disabled]="disabled() || recorder.busy()"
              (click)="error.set(''); changeClip.emit(null)"
            >
              Удалить запись
            </button>
          }
        </div>
        <small>До 512 КиБ · WebM, M4A, MP3, Ogg или WAV</small>
      }
    }
    @if (error()) {
      <small role="alert">{{ error() }}</small>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 8px;
      grid-template-columns: minmax(0, 1fr);
      scroll-margin-block: 120px;
    }
    .options {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    audio {
      width: 100%;
      min-width: 0;
    }
    [role='alert'] {
      color: var(--accent);
    }
  `,
})
export class AudioAnswer implements OnDestroy {
  readonly editable = input(false);
  readonly disabled = input(false);
  readonly number = input.required<number>();
  readonly clip = input<Blob>();
  readonly changeClip = output<Blob | null>();
  readonly recorder = inject(VoiceRecorder);
  readonly recording = signal(false);
  private attempt = 0;
  readonly error = signal('');
  readonly url = signal('');
  private readonly player = viewChild<ElementRef<HTMLAudioElement>>('player');
  readonly recordButton = viewChild<ElementRef<HTMLButtonElement>>('recordButton');
  constructor() {
    effect((cleanup) => {
      const clip = this.clip();
      const url = clip ? URL.createObjectURL(clip) : '';
      this.url.set(url);
      this.error.set('');
      if (url) cleanup(() => URL.revokeObjectURL(url));
    });
    effect(() => {
      if (!this.editable()) this.cancel();
    });
  }
  async record() {
    if (this.disabled() || this.recorder.busy()) return;
    this.player()?.nativeElement.pause();
    this.error.set('');
    const attempt = ++this.attempt;
    this.recording.set(true);
    try {
      const file = await this.recorder.start(limit, 32000);
      if (file && this.attempt === attempt) this.select(file);
    } catch (e) {
      if (this.attempt === attempt) this.error.set((e as Error).message);
    } finally {
      if (this.attempt === attempt) this.recording.set(false);
    }
  }
  select(file?: File) {
    if (!file || this.disabled() || !this.editable()) return;
    if (!file.size || file.size > limit) {
      this.error.set('Нужна непустая запись до 512 КиБ. Попробуйте записать короче.');
      return;
    }
    const type = file.type
      .split(';')[0]
      .replace('audio/x-m4a', 'audio/mp4')
      .replace('audio/x-wav', 'audio/wav');
    if (!['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/wav'].includes(type)) {
      this.error.set('Выберите аудиофайл одного из указанных форматов.');
      return;
    }
    this.changeClip.emit(file.slice(0, file.size, type));
  }
  cancel() {
    this.attempt++;
    if (this.recording()) this.recorder.cancel();
    this.recording.set(false);
  }
  ngOnDestroy() {
    this.cancel();
  }
}
