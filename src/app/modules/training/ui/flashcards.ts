import {
  Component,
  computed,
  effect,
  inject,
  input,
  OnDestroy,
  output,
  viewChild,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { Assignment, WordAudio } from '../../../core/domain/cloud';
import { CardAudio } from '../application/card-audio';
import { wordAudioPath } from '../domain/word-audio';
import { Remark } from '../../review/ui/remark';
import { WordAudioComposer } from './word-audio-composer';
import { Player } from '../../materials/application/player';
import { Scan } from '../../books/ui/scan';
import { Entry } from '../../books/domain/book';
import { CardPhoto } from './card-photo';
import { cardIllustration } from './illustrations';

export interface CardPlan {
  keys: string[];
  title: string;
  free: boolean;
  listening: boolean;
}

const labels = ['Снова', 'Трудно', 'Хорошо', 'Легко'];
function interval(ms: number) {
  const min = Math.round(ms / 60000);
  if (min < 60) return Math.max(1, min) + ' мин';
  if (min < 1440) return Math.round(min / 60) + ' ч';
  return Math.round(min / 1440) + ' дн.';
}

@Component({
  selector: 'kb-flashcards',
  imports: [RouterLink, Scan, CardPhoto, NgTemplateOutlet, WordAudioComposer, Remark],
  templateUrl: './flashcards.html',
  styleUrl: './flashcards.scss',
})
export class Flashcards implements OnDestroy {
  readonly composer = viewChild(WordAudioComposer);
  readonly cardIllustration = cardIllustration;
  study = inject(StudyService);
  player = inject(Player);
  readonly audio = inject(CardAudio);
  plan = input.required<CardPlan>();
  assignment = input<Assignment>();
  preview = input(false);
  trialAnswer = output<string>();
  private readonly recordings = computed(() =>
    this.audio.recordings(this.assignment()?.group || (this.preview() ? 'book' : undefined)),
  );
  readonly takes = computed(() => this.recordings().get(this.current()?.id ?? '') ?? []);
  readonly personal = computed(() => this.audio.personal(this.assignment()?.group));
  readonly label = (take: WordAudio) =>
    take.source === 'book' ? 'Запись учебника' : 'Запись от учителя (' + take.name + ')';
  readonly path = wordAudioPath;
  constructor() {
    effect(() => {
      const key = this.player.key();
      if (
        (key.startsWith('wordAudio/') || key.startsWith('bookAudio/')) &&
        !this.takes().some((take) => this.path(take) === key)
      )
        this.player.stop();
    });
  }
  closed = output<void>();
  labels = labels;
  index = signal(0);
  revealed = signal(false);
  busy = signal(false);
  last = signal('');
  key = computed(() => this.plan().keys[this.index()]);
  current = computed(() =>
    this.study.trainingWords().find((w) => w.id === this.key()?.slice(0, -2)),
  );
  forward = computed(() => this.key()?.endsWith(':k'));
  readonly translation = computed(() => {
    const ru = this.current()?.ru ?? '';
    // Сохраняем пробел и скобки в полном тексте перевода.
    const detail = ru.match(/ \([^()]+\)$/u)?.[0] ?? '';
    return { main: ru.slice(0, ru.length - detail.length), detail };
  });
  times: string[] = [];
  audioKey(w: Entry) {
    return this.audio.personalKey(w.id);
  }
  listen(w: Entry) {
    if (!this.personal().has(this.audioKey(w))) return;
    const key = this.audioKey(w);
    if (this.player.key() === key) this.player.toggle();
    else void this.study.run(() => this.player.open(key));
  }
  canPropose(take: WordAudio) {
    return this.audio.teaching().some((g) => g.id === take.group);
  }
  lastTake?: WordAudio;
  listenTeacher(take: WordAudio) {
    if (!this.takes().includes(take)) return;
    this.lastTake = take;
    void this.study.run(() => this.player.pronunciation(this.path(take), this.label(take)));
  }
  attach(event: Event, w: Entry) {
    if (!this.study.user()?.local) return;
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const key = this.audioKey(w);
    void this.study.run(async () => {
      await this.player.add(file, key);
      if (this.player.key() === key) this.player.stop();
    });
  }
  private stopAudio() {
    const word = this.current();
    if (
      this.player.key().startsWith('wordAudio/') ||
      this.player.key().startsWith('bookAudio/') ||
      (word && this.player.key() === this.audioKey(word))
    )
      this.player.stop();
  }
  ngOnDestroy() {
    this.stopAudio();
  }
  finish() {
    this.stopAudio();
    this.closed.emit();
  }
  next() {
    this.lastTake = undefined;
    this.stopAudio();
    this.index.update((i) => i + 1);
    this.revealed.set(false);
  }
  reveal() {
    const at = Date.now();
    const key = this.key();
    if (!this.plan().free && !this.preview())
      this.times = this.labels.map((_, i) =>
        interval(
          this.study.scheduler.next(
            key,
            this.study.state().cards[key],
            at,
            i + 1,
            this.study.retention(),
          ).due - at,
        ),
      );
    this.revealed.set(true);
  }
  async rate(grade: number) {
    if (this.busy() || !this.revealed() || this.plan().free) return;
    if (this.preview()) {
      if (grade >= 3) this.trialAnswer.emit(this.key());
      this.next();
      return;
    }
    this.busy.set(true);
    try {
      this.last.set(await this.study.grade(this.key(), grade, Date.now(), this.assignment()));
      this.next();
    } catch (e) {
      this.study.fail(e);
    } finally {
      this.busy.set(false);
    }
  }
  async undo() {
    if (!this.last() || this.busy()) return;
    this.busy.set(true);
    try {
      await this.study.undo(this.last());
      this.stopAudio();
      this.index.update((i) => i - 1);
      this.last.set('');
      this.revealed.set(false);
    } catch (e) {
      this.study.fail(e);
    } finally {
      this.busy.set(false);
    }
  }
}
