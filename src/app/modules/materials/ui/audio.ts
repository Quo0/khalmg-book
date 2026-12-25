import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Player } from '../application/player';
import {
  AudioMark,
  MarkDraft,
  clockTime,
  markChanges,
  markKey,
  parseTime,
  personalMarks,
} from '../domain/audio-marks';
import { Workspace } from '../../../core/application/workspace';
import { StudyService } from '../../../core/application/study.service';

@Component({
  selector: 'kb-audio',
  imports: [FormsModule],
  templateUrl: './audio.html',
  styleUrl: './audio.scss',
})
export class AudioPanel {
  readonly workspace = inject(Workspace);
  readonly p = inject(Player);
  private readonly study = inject(StudyService);
  private readonly injector = inject(Injector);
  private readonly chips = viewChildren<ElementRef<HTMLButtonElement>>('chip');
  private readonly editor = viewChild.required<ElementRef<HTMLDialogElement>>('editor');
  readonly time = clockTime;
  readonly personal = computed(() =>
    this.workspace.student() ? personalMarks(this.study.fields(), this.p.key()) : [],
  );
  readonly marks = computed(() => {
    const system = this.p.lessonMarks.hasValue() ? this.p.lessonMarks.value() : [];
    return [...system, ...this.personal()].sort((a, b) => a.time - b.time);
  });
  readonly marked = computed(() =>
    this.personal().some((m) => m.time === Math.floor(this.p.time())),
  );
  readonly saving = signal(false);
  readonly error = signal('');
  private before: AudioMark[] = [];
  private track = '';
  draft: MarkDraft[] = [];

  async mark() {
    if (this.saving() || !this.workspace.student() || this.p.time() >= this.p.duration()) return;
    if (this.marked()) return this.study.flash('На этой секунде уже есть метка');
    const track = this.p.key();
    const second = Math.floor(this.p.time());
    this.saving.set(true);
    try {
      await this.study.put(markKey(track, second), '1');
      afterNextRender(
        () => {
          if (this.p.key() !== track) return;
          const index = this.marks().findIndex((m) => !m.system && m.time === second);
          this.chips()[index]?.nativeElement.scrollIntoView({
            block: 'nearest',
            inline: 'nearest',
          });
        },
        { injector: this.injector },
      );
    } catch (e) {
      this.study.fail(e);
    } finally {
      this.saving.set(false);
    }
  }

  edit() {
    this.track = this.p.key();
    this.before = this.personal();
    this.draft = this.before.map((m) => ({ time: clockTime(m.time), title: m.title }));
    this.error.set('');
    this.editor().nativeElement.showModal();
  }

  preview(mark: MarkDraft) {
    try {
      this.p.seek(parseTime(mark.time, this.p.duration()));
      if (!this.p.playing()) this.p.toggle();
      this.error.set('');
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  async save() {
    if (this.saving() || !this.workspace.student()) return;
    if (
      this.track !== this.p.key() ||
      JSON.stringify(this.before) !== JSON.stringify(this.personal())
    ) {
      this.error.set('Метки изменились. Откройте редактор заново.');
      return;
    }
    const dialog = this.editor().nativeElement;
    try {
      const changes = markChanges(this.before, this.draft, this.p.duration());
      if (changes.size) {
        this.saving.set(true);
        await this.study.save(
          Array.from(changes, ([time, value]) => ({
            id: crypto.randomUUID(),
            type: 'put',
            key: markKey(this.track, time),
            at: Date.now(),
            value,
          })),
        );
      }
      dialog.close();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Не удалось сохранить метки.');
    } finally {
      this.saving.set(false);
    }
  }
}
