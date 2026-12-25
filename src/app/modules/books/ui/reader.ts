import { Workspace, watchDraft } from '../../../core/application/workspace';
import {
  Component,
  inject,
  signal,
  computed,
  resource,
  ElementRef,
  HostListener,
  OnDestroy,
  viewChild,
} from '@angular/core';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { NoteEditor } from '../../questions/ui/note-editor';
import { StudyService } from '../../../core/application/study.service';
import { DocumentRenderer, sectionAt } from '../domain/book';
import { injectLessonAudio } from './lesson-audio';
@Component({
  imports: [RouterLink, NoteEditor],
  styleUrl: './reader.scss',
  template: ` <div class="reader" [class.focus]="focus()" [class.quiet]="quiet && !writing">
    <header class="bar">
      <a
        class="icon"
        [routerLink]="section()?.lesson ? ['/lesson', section()?.lesson] : ['/book']"
        aria-label="Назад"
        ><i class="pi pi-arrow-left"></i
      ></a>
      <div class="grow">
        <small>ПККЯ · Часть I</small>
        <h3>{{ section()?.lesson ? 'Урок ' + section()?.lesson : section()?.title }}</h3>
      </div>
      @if (lessonAudio(); as audio) {
        <button
          class="icon listen"
          [class.mint]="audio.active"
          [title]="audio.title"
          [attr.aria-label]="audio.title"
          (click)="audio.toggle()"
        >
          <i aria-hidden="true" [class]="audio.active ? audio.icon : 'pi pi-headphones'"></i>
        </button>
      }
      @if (workspace.student()) {
        @let saved = study.favorites().includes('p' + page());
        <button
          class="icon"
          aria-label="Избранное"
          [attr.aria-pressed]="saved"
          (click)="study.toggle('p' + page())"
        >
          <i [class]="saved ? 'pi pi-bookmark-fill' : 'pi pi-bookmark'"></i>
        </button>
        @for (action of actions; track action.kind) {
          @let open = writing === action.kind;
          @let label = open ? action.close : action.label;
          <button
            class="icon write"
            [title]="label"
            [attr.aria-label]="label"
            [attr.aria-expanded]="open"
            [disabled]="editor()?.saving()"
            (click)="writing = open ? null : action.kind"
          >
            <i [class]="open ? 'pi pi-times' : action.icon"></i>
          </button>
        }
      } @else if (workspace.teacher() && section()?.lesson) {
        <a
          class="icon mint"
          routerLink="/words"
          [queryParams]="{ lesson: section()?.lesson }"
          aria-label="Замечания и озвучка слов урока"
          title="Замечания и озвучка слов урока"
          ><i class="pi pi-flag" aria-hidden="true"></i
        ></a>
      }
      <button
        class="icon fullscreen"
        (click)="focus.set(!focus())"
        [attr.aria-label]="focus() ? 'Выйти из полноэкранного режима' : 'На весь экран'"
      >
        <i [class]="focus() ? 'pi pi-window-minimize' : 'pi pi-window-maximize'"></i>
      </button>
      <button
        class="icon panels"
        (click)="quiet = !quiet"
        [attr.aria-label]="quiet ? 'Показать панели' : 'Скрыть панели'"
      >
        <i [class]="quiet ? 'pi pi-eye' : 'pi pi-eye-slash'"></i>
      </button>
    </header>
    @if (writing === 'note') {
      <kb-note-editor fixed="note" [page]="page()" [(text)]="note" (done)="writing = null" />
    } @else if (writing === 'question') {
      <kb-note-editor
        fixed="question"
        [page]="page()"
        [(text)]="question"
        (done)="writing = null"
      />
    }
    <div
      #paper
      class="paper"
      [class.zoomed]="scale > 1"
      (pointerdown)="down($event)"
      (pointermove)="move($event)"
      (pointerup)="up($event)"
      (pointercancel)="pointers.clear()"
      (scroll)="rememberPosition()"
      (dblclick)="zoom(scale > 1 ? 1 : 2, $event)"
      (wheel)="wheel($event)"
    >
      @if (image.isLoading()) {
        <span class="muted">Открываем страницу…</span>
      } @else if (image.error()) {
        <section class="stack">
          <h3>Страница недоступна</h3>
          <span>Подключитесь к интернету и скачайте учебник для чтения офлайн.</span
          ><a routerLink="/downloads" class="primary">К загрузкам</a
          ><button class="outline" (click)="image.reload()">Повторить</button>
        </section>
      } @else if (image.hasValue()) {
        <img draggable="false" [src]="image.value()" [alt]="'Страница ' + page()" />
      }
    </div>
    <footer class="bar">
      <button
        class="icon"
        [disabled]="page() <= 0"
        (click)="go(page() - 1)"
        aria-label="Предыдущая страница"
      >
        <i class="pi pi-chevron-left"></i>
      </button>
      <form (submit)="$event.preventDefault(); go(+num.value); num.blur()" class="bar">
        <input
          title="Номер печатной страницы. Обложка 0"
          aria-label="Страница"
          class="short"
          type="number"
          inputmode="numeric"
          enterkeyhint="go"
          required
          #num
          [value]="page()"
          min="0"
          max="328"
        /><small>/ 328</small>
      </form>
      <button class="icon smaller" aria-label="Уменьшить" (click)="stepZoom(-1)">
        <i class="pi pi-minus"></i>
      </button>
      <button class="icon larger" aria-label="Увеличить" (click)="stepZoom(1)">
        <i class="pi pi-plus"></i>
      </button>
      <button
        class="icon"
        [disabled]="page() >= 328"
        (click)="go(page() + 1)"
        aria-label="Следующая страница"
      >
        <i class="pi pi-chevron-right"></i>
      </button>
    </footer>
  </div>`,
})
export class Reader implements OnDestroy {
  readonly workspace = inject(Workspace);
  study = inject(StudyService);
  private router = inject(Router);
  private renderer = inject(DocumentRenderer);
  page = signal(
    Math.max(0, Math.min(328, parseInt(inject(ActivatedRoute).snapshot.params['page'], 10) || 0)),
  );
  section = computed(() => sectionAt(this.page()));
  readonly lessonAudio = injectLessonAudio(this.section);
  focus = signal(false);
  image = resource({
    params: () => this.page(),
    loader: ({ params }) => this.renderer.render(params, 1700),
  });
  readonly actions = [
    { kind: 'note', label: 'Заметка', close: 'Закрыть заметку', icon: 'pi pi-pen-to-square' },
    {
      kind: 'question',
      label: 'Вопрос преподавателю',
      close: 'Закрыть вопрос',
      icon: 'pi pi-comment',
    },
  ] as const;
  readonly editor = viewChild(NoteEditor);
  writing: 'note' | 'question' | null = null;
  note = '';
  question = '';
  quiet = false;
  scale = 1;
  private readonly paper = viewChild.required<ElementRef<HTMLElement>>('paper');
  private readonly orientation = matchMedia('(orientation: landscape)');
  private landscape = this.orientation.matches;
  private position = 0;
  pointers = new Map<number, PointerEvent>();
  private origin?: PointerEvent;
  constructor() {
    watchDraft(() => !!(this.note.trim() || this.question.trim()));
    if (this.workspace.enteringMode() === 'student')
      void this.study.put('position', String(this.page()));
  }
  go(p: number) {
    if (!Number.isInteger(p) || p < 0 || p > 328) return;
    if (this.note.trim() || this.question.trim()) {
      this.study.flash(
        this.note.trim() ? 'Сначала сохраните заметку' : 'Сначала сохраните или отправьте вопрос',
      );
      return;
    }
    this.page.set(p);
    this.position = 0;
    this.resetView();
    void this.router.navigate(['/read', p], { replaceUrl: true });
    if (this.workspace.student()) void this.study.put('position', String(p));
  }
  rememberPosition() {
    const box = this.paper().nativeElement;
    const range = box.scrollHeight - box.clientHeight;
    if (range > 0 && this.orientation.matches === this.landscape)
      this.position = box.scrollTop / range;
  }
  @HostListener('window:resize') resize() {
    if (this.orientation.matches === this.landscape) return;
    this.landscape = this.orientation.matches;
    this.quiet = false;
    this.resetView();
  }
  private resetView() {
    const box = this.paper().nativeElement;
    this.scale = 1;
    box.style.removeProperty('--zoom');
    box.scrollTo(0, this.position * (box.scrollHeight - box.clientHeight));
  }
  stepZoom(direction: 1 | -1) {
    const round = direction > 0 ? Math.floor : Math.ceil;
    this.zoom((round(this.scale * 2) + direction) / 2);
  }
  zoom(n: number, anchor?: { clientX: number; clientY: number }) {
    const box = this.paper().nativeElement;
    const img = box.querySelector('img');
    if (!img?.naturalWidth) return;
    const page = img.getBoundingClientRect();
    // В альбомном режиме можно уменьшить скан от ширины экрана до целой страницы.
    const min = Math.min(1, (box.clientHeight * this.scale) / page.height);
    const next = Math.max(min, Math.min(5, n));
    if (next === this.scale) return;
    const view = box.getBoundingClientRect();
    const x = anchor?.clientX ?? view.left + view.width / 2;
    const y = anchor?.clientY ?? view.top + view.height / 2;
    const ratio = next / this.scale;
    this.scale = next;
    box.style.setProperty('--zoom', next * 100 + '%');
    box.scrollTo(
      (x - page.left) * ratio - (x - view.left),
      (y - page.top) * ratio - (y - view.top),
    );
  }
  down(e: PointerEvent) {
    if (!this.image.hasValue()) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, e);
    this.origin = this.pointers.size === 1 ? e : undefined;
  }
  distance() {
    const [a, b] = this.pointers.values();
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }
  move(e: PointerEvent) {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const d = this.pointers.size === 2 ? this.distance() : 0;
    this.pointers.set(e.pointerId, e);
    if (d) {
      const [a, b] = this.pointers.values();
      this.zoom((this.scale * this.distance()) / d, {
        clientX: (a.clientX + b.clientX) / 2,
        clientY: (a.clientY + b.clientY) / 2,
      });
      return;
    }
    if (this.scale > 1 || e.pointerType !== 'touch')
      this.paper().nativeElement.scrollBy(prev.clientX - e.clientX, prev.clientY - e.clientY);
  }
  up(e: PointerEvent) {
    if (!this.pointers.delete(e.pointerId) || !this.origin) return;
    const dx = this.origin.clientX - e.clientX;
    const dy = this.origin.clientY - e.clientY;
    if (this.scale <= 1 && Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.5))
      this.go(this.page() + Math.sign(dx));
    else if (this.landscape && !this.writing && Math.hypot(dx, dy) < 8) this.quiet = !this.quiet;
  }
  wheel(e: WheelEvent) {
    if (e.ctrlKey) {
      e.preventDefault();
      this.zoom(this.scale - e.deltaY * 0.01, e);
    }
  }
  @HostListener('document:keydown', ['$event']) key(e: KeyboardEvent) {
    if ((e.target as HTMLElement).matches('input,textarea,select')) return;
    if (e.key === 'ArrowRight') this.go(this.page() + 1);
    if (e.key === 'ArrowLeft') this.go(this.page() - 1);
    if (e.key === 'Escape') {
      this.quiet = false;
      this.focus.set(false);
    }
  }
  ngOnDestroy() {
    this.renderer.reset();
  }
}
