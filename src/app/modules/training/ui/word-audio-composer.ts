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
import { CardPhotos } from '../application/card-photos';
import { cardSnapshot } from '../../review/ui/snapshot';
import { ReviewMedia } from '../../review/ui/review-media';
import { CardReviewsService, reviewError } from '../../../core/application/card-reviews.service';
import { wordAudioPath } from '../domain/word-audio';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Group, WordAudio } from '../../../core/domain/cloud';
import { Entry } from '../../books/domain/book';
import { Player } from '../../materials/application/player';
import { VoiceRecorder } from '../../materials/application/voice-recorder';
import { fileError, maxBytes } from '../../materials/domain/material';
import { CardAudio } from '../application/card-audio';

@Component({
  selector: 'kb-word-audio-composer',
  providers: [VoiceRecorder],
  imports: [DatePipe, RouterLink, ReviewMedia],
  templateUrl: './word-audio-composer.html',
  styleUrl: './word-audio-composer.scss',
})
export class WordAudioComposer implements OnDestroy {
  constructor() {
    watchDraft(() => !!(this.recorder.busy() || this.file()));
  }

  readonly card = input<Entry>();
  readonly word = signal<Entry | undefined>(undefined);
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
        (take) => take.word === this.word()?.id && this.selected().includes(take.group),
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

  readonly destination = signal<'groups' | 'book'>('groups');
  readonly consent = signal(false);
  readonly existing = signal<WordAudio | undefined>(undefined);
  readonly proposed = signal('');
  private readonly reviews = inject(CardReviewsService);
  private readonly photos = inject(CardPhotos);
  readonly path = wordAudioPath;
  readonly own = computed(
    () =>
      this.study
        .classroom()
        .wordAudio?.filter(
          (t) =>
            t.word === this.word()?.id &&
            t.author === this.study.user()?.id &&
            this.groups().some((g) => g.id === t.group),
        ) ?? [],
  );
  readonly book = computed(() => this.destination() === 'book');
  private requestId = '';
  title(t: WordAudio) {
    return this.groups().find((g) => g.id === t.group)?.title;
  }
  setDestination(dest: 'groups' | 'book') {
    this.destination.set(dest);
    this.consent.set(false);
    this.existing.set(undefined);
    this.error.set('');
  }
  use(take?: WordAudio) {
    this.consent.set(false);
    this.requestId = crypto.randomUUID();
    this.existing.set(take);
  }
  show(word: Entry, take?: WordAudio) {
    this.player.stop();
    this.word.set(word);
    // Keep recipients fixed while a draft is open, even when another group arrives during sync.
    this.groups.set(
      [...this.audio.teaching()].sort((a, b) => a.title.localeCompare(b.title, 'ru')),
    );
    this.proposed.set('');
    this.setDestination(take || !this.groups().length ? 'book' : 'groups');
    this.use(take);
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
    this.requestId = crypto.randomUUID();
    this.consent.set(false);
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
    if (!word?.lesson) return;
    const file = this.file();
    if (this.book()) {
      const source = this.existing();
      if (
        (!source && (!file || !this.playable())) ||
        this.saving() ||
        this.recorder.busy() ||
        !this.study.online() ||
        !this.consent()
      )
        return;
      this.saving.set(true);
      this.error.set('');
      try {
        const card = await cardSnapshot(word, this.photos);
        const id = await this.reviews.send(
          {
            requestId: this.requestId,
            card,
            category: 'Озвучка',
            consent: true,
            ...(source ? { source: { group: source.group, id: source.id } } : {}),
          },
          !source && file ? [file] : [],
        );
        this.proposed.set(id);
        this.choose();
      } catch (e) {
        this.error.set(reviewError(e));
      } finally {
        this.saving.set(false);
      }
      return;
    }
    const ids = this.selected();
    if (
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
      // Refresh the selected take before closing so an immediate reload sees the new version.
      if (failed.length < ids.length) await this.study.sync();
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
    } finally {
      this.saving.set(false);
    }
  }
  close() {
    this.dialog().nativeElement.close();
    this.clear();
  }
  clear() {
    this.word.set(undefined);
    this.recorder.cancel();
    this.existing.set(undefined);
    this.proposed.set('');
    this.choose();
  }
  ngOnDestroy() {
    this.clear();
  }
}
