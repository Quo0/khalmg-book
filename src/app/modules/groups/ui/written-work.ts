import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { fromEvent, map } from 'rxjs';
import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChildren,
} from '@angular/core';
import { StudyService } from '../../../core/application/study.service';
import { watchDraft, Workspace } from '../../../core/application/workspace';
import { WrittenWorkService } from '../../../core/application/written-work.service';
import { Assignment, Group, Membership, Summary } from '../../../core/domain/cloud';
import { AudioAnswer } from './audio-answer';
import { VoiceRecorder } from '../../materials/application/voice-recorder';
import { sectionsOf } from '../../../core/domain/assignments';
import {
  workTarget,
  WrittenDrafts,
  WrittenWorkRepository,
} from '../../../core/domain/written-work';
import { specialLetters } from '../../books/domain/book';

@Component({
  selector: 'kb-written-work',
  imports: [DatePipe, NgTemplateOutlet, AudioAnswer],
  providers: [VoiceRecorder],
  templateUrl: './written-work.html',
  styleUrl: './written-work.scss',
  host: { class: 'stack' },
})
export class WrittenWork {
  readonly a = input.required<Assignment>({ alias: 'assignment' });
  readonly group = input<Group>();
  readonly review = input<Membership>();
  readonly score = input<Summary>();
  readonly preview = input(false);
  readonly reportTask = output<number>();
  readonly checkbox = input<TemplateRef<{ $implicit: number }>>();
  readonly study = inject(StudyService);
  readonly form = new WrittenWorkService(inject(WrittenWorkRepository), inject(WrittenDrafts));
  readonly fields = viewChildren<ElementRef<HTMLTextAreaElement>>('field');
  private readonly feedback = viewChildren<ElementRef<HTMLElement>>('feedback');
  private readonly workspace = inject(Workspace);
  private readonly route = inject(ActivatedRoute);
  private readonly visible = toSignal(
    fromEvent(document, 'visibilitychange').pipe(map(() => !document.hidden)),
    { initialValue: !document.hidden },
  );
  readonly letters = specialLetters;
  readonly active = signal('');
  readonly missing = signal('');
  readonly retry = signal(0);
  readonly recorder = inject(VoiceRecorder);
  readonly recordings = viewChildren(AudioAnswer);
  readonly sections = computed(() => sectionsOf(this.a()));
  readonly prompts = computed(() =>
    this.sections().flatMap((s) => s.blocks.filter((b) => b.kind !== 'check')),
  );
  readonly clips = computed(
    () => new Map(this.form.submission()?.clips?.map((c) => [c.taskId, c.blob])),
  );
  readonly filled = computed(() => this.prompts().filter((b) => this.hasAnswer(b.id)).length);
  private hasAnswer(id: string) {
    return this.form.values()[id]?.trim() || this.form.clips().has(id);
  }
  record(id: string, clip: Blob | null) {
    if (clip && this.missing() === id) this.missing.set('');
    void this.form.record(id, clip, this.preview());
  }
  readonly submitted = computed(() => !!this.score()?.written || !!this.form.submission());
  readonly answers = computed(
    () => new Map(this.form.submission()?.answers.map((l) => [l.taskId, l.text])),
  );
  readonly comments = computed(
    () => new Map(this.form.submission()?.comments.map((l) => [l.taskId, l.text])),
  );
  readonly context = computed(
    () => {
      const a = this.a(),
        g = this.group(),
        user = this.study.user(),
        review = this.review();
      if (this.preview() || !g || !user || a.group !== g.id || (review && g.teacher !== user.id))
        return null;
      const member = g.members.find((m) => m.id === (review?.id ?? user.id));
      if (!member) return null;
      return {
        target: workTarget(a, g, member),
        submitted: !!this.score()?.written,
        feedback: this.score()?.written?.commentedAt,
        review: !!review,
      };
    },
    // A deadline or order change keeps all prompts and their IDs. Preserve unsent text
    // while still invalidating requests on an enrolment or teacher change.
    {
      equal: (a, b) =>
        a === b ||
        (!!a &&
          !!b &&
          a.target.group === b.target.group &&
          a.target.assignment === b.target.assignment &&
          a.target.student === b.target.student &&
          a.target.joinedAt === b.target.joinedAt &&
          a.target.teacher === b.target.teacher &&
          a.target.teacherEpoch === b.target.teacherEpoch &&
          a.submitted === b.submitted &&
          a.feedback === b.feedback &&
          a.review === b.review),
    },
  );
  constructor() {
    watchDraft(() => this.form.dirty() || this.recorder.busy());
    let shown = '';
    effect((cleanup) => {
      const el = this.feedback()[0]?.nativeElement;
      const work = this.form.submission();
      if (!el || !this.visible() || this.preview() || this.review() || !work?.commentedAt) return;
      const notice = this.workspace
        .feedbackNotices()
        .find(
          (n) =>
            n.a.id === work.assignment && n.a.group === work.group && n.at === work.commentedAt,
        );
      if (!notice) return;
      if (
        shown !== notice.key &&
        this.route.snapshot.queryParamMap.get('feedback') === String(notice.at)
      ) {
        shown = notice.key;
        el.focus({ preventScroll: true });
        el.scrollIntoView({ block: 'center' });
      }
      if (!notice.unread) return;
      const observer = new IntersectionObserver(
        (entries) => {
          if (
            document.hidden ||
            this.form.submission() !== work ||
            this.study.user()?.id !== work.student ||
            !entries.some((e) => e.isIntersecting && e.intersectionRect.height > 0)
          )
            return;
          observer.disconnect();
          void this.study.run(() => this.study.put(notice.key, '1'));
        },
        { rootMargin: '-70px 0px -72px 0px' },
      );
      for (const note of this.feedback()) observer.observe(note.nativeElement);
      cleanup(() => observer.disconnect());
    });
    effect((cleanup) => {
      const context = this.context();
      this.retry();
      this.missing.set('');
      if (context)
        untracked(() => void this.form.open(context.target, context.review, context.submitted));
      cleanup(() => {
        this.recorder.cancel();
        this.form.close();
      });
    });
  }
  edit(id: string, text: string) {
    if (text.trim() && this.missing() === id) this.missing.set('');
    if (this.preview()) this.form.values.update((v) => ({ ...v, [id]: text }));
    else void this.form.edit(id, text);
  }
  insert(field: HTMLTextAreaElement, id: string, letter: string) {
    if (field.value.length - (field.selectionEnd - field.selectionStart) >= 4000) return;
    field.setRangeText(letter, field.selectionStart, field.selectionEnd, 'end');
    field.focus();
    this.edit(id, field.value);
  }
  async send() {
    const c = this.context();
    if (!c || !this.study.online() || this.group()?.archivedAt || this.form.busy()) return;
    if (!c.review) {
      if (this.recorder.busy()) return;
      const missing = this.prompts().find((b) => !this.hasAnswer(b.id));
      if (missing) {
        this.missing.set(missing.id);
        if (missing.kind === 'audio')
          this.recordings()
            .find((r) => r.number() === missing.index + 1)
            ?.recordButton()
            ?.nativeElement.focus();
        else
          this.fields()
            .find((f) => f.nativeElement.dataset['id'] === missing.id)
            ?.nativeElement.focus();
        return;
      }
      if (this.form.changedTeacher()) {
        if (!confirm('У группы сменился преподаватель. Отправить ответы новому преподавателю?'))
          return;
        this.form.changedTeacher.set(false);
      }
    }
    if (await this.form.send(this.a().revision)) await this.study.sync();
  }
}
