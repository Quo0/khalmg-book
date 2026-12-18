import { watchDraft } from '../../../core/application/workspace';
import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  OnDestroy,
  signal,
  viewChild,
} from '@angular/core';
import { StudyService } from '../../../core/application/study.service';
import { Group } from '../../../core/domain/cloud';
import { Entry } from '../../books/domain/book';
import { Player } from '../../materials/application/player';
import { VoiceRecorder } from '../../materials/application/voice-recorder';
import { fileError, maxBytes } from '../../materials/domain/material';
import { CardAudio } from '../application/card-audio';

@Component({
  selector: 'kb-word-audio-composer',
  providers: [VoiceRecorder],
  templateUrl: './word-audio-composer.html',
  styleUrl: './word-audio-composer.scss',
})
export class WordAudioComposer implements OnDestroy {
  constructor() {
    watchDraft(() => !!(this.recorder.busy() || this.file()));
  }

  readonly word = input.required<Entry>();
  readonly study = inject(StudyService);
  readonly recorder = inject(VoiceRecorder);
  private readonly audio = inject(CardAudio);
  private readonly player = inject(Player);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  readonly groups = signal<Group[]>([]);
  readonly selected = signal<string[]>([]);
  readonly all = computed(() => this.groups().length === this.selected().length);
  readonly replacing = computed(() =>
    this.study
      .classroom()
      .wordAudio?.some(
        (take) => take.word === this.word().id && this.selected().includes(take.group),
      ),
  );
  readonly saving = signal(false);
  readonly error = signal('');
  readonly draft = signal('');
  readonly playable = signal(false);
  readonly file = signal<File | undefined>(undefined);
  readonly duration = computed(
    () =>
      Math.floor(this.recorder.seconds() / 60) +
      ':' +
      String(this.recorder.seconds() % 60).padStart(2, '0'),
  );

  show() {
    this.player.stop();
    // Keep recipients fixed while a draft is open, even when another group arrives during sync.
    this.groups.set(
      [...this.audio.teaching()].sort((a, b) => a.title.localeCompare(b.title, 'ru')),
    );
    this.toggleAll(true);
    this.dialog().nativeElement.showModal();
  }
  toggleAll(checked: boolean) {
    this.selected.set(checked ? this.groups().map((g) => g.id) : []);
  }
  toggle(id: string, checked: boolean) {
    this.selected.update((ids) => (checked ? [...ids, id] : ids.filter((g) => g !== id)));
  }
  choose(file?: File) {
    this.playable.set(false);
    if (this.draft()) URL.revokeObjectURL(this.draft());
    this.draft.set('');
    this.file.set(undefined);
    this.error.set('');
    if (!file) return;
    const error = file.type.startsWith('audio/') ? fileError(file) : 'Выберите аудиофайл.';
    if (error) return this.error.set(error);
    this.file.set(file);
    this.draft.set(URL.createObjectURL(file));
  }
  async record() {
    this.choose();
    try {
      const file = await this.recorder.start(maxBytes);
      if (file) this.choose(file);
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
  async publish() {
    const word = this.word();
    const file = this.file();
    const ids = this.selected();
    if (
      !word.lesson ||
      !file ||
      !ids.length ||
      this.saving() ||
      !this.study.online() ||
      this.recorder.busy() ||
      !this.playable()
    )
      return;
    const allowed = this.audio.teaching();
    if (!ids.every((id) => allowed.some((g) => g.id === id))) {
      this.error.set('Доступ к группам изменился. Откройте форму заново.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    const take = crypto.randomUUID();
    try {
      const results = await Promise.allSettled(
        ids.map((group) => this.study.groups.publishWordAudio(group, word.id, take, file)),
      );
      const failed = ids.filter((_, i) => results[i].status === 'rejected');
      if (failed.length) {
        this.selected.set(failed);
        this.error.set(
          failed.length === ids.length
            ? 'Не удалось опубликовать. Проверьте подключение и доступ к группам.'
            : 'Запись опубликована не во всех группах. Выбраны только группы для повторной отправки.',
        );
      } else {
        this.close();
        this.study.flash('Произношение опубликовано');
      }
      if (failed.length < ids.length) await this.study.sync();
    } finally {
      this.saving.set(false);
    }
  }
  close() {
    this.dialog().nativeElement.close();
    this.clear();
  }
  clear() {
    this.recorder.cancel();
    this.choose();
  }
  ngOnDestroy() {
    this.clear();
  }
}
