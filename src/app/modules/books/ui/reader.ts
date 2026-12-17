import {
  Component,
  inject,
  signal,
  computed,
  resource,
  HostListener,
  OnDestroy,
} from '@angular/core';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudyService } from '../../../core/application/study.service';
import { DocumentRenderer, sectionAt } from '../domain/book';
@Component({
  imports: [RouterLink, FormsModule],
  template: ` <div class="reader" [class.focus]="focus()">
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
      <button class="icon" aria-label="Избранное" (click)="study.toggle('p' + page())">
        <i
          [class]="
            study.favorites().includes('p' + page()) ? 'pi pi-bookmark-fill' : 'pi pi-bookmark'
          "
        ></i>
      </button>
      <button aria-label="Заметка" class="icon" (click)="writing = !writing">
        <i class="pi pi-pen-to-square"></i>
      </button>
      <button class="icon" (click)="focus.set(!focus())" aria-label="На весь экран">
        <i class="pi pi-window-maximize"></i>
      </button>
    </header>
    @if (writing) {
      <section class="box">
        <textarea placeholder="Заметка на полях…" [(ngModel)]="note"></textarea>
        <div class="bar wrap">
          <label><input type="checkbox" [(ngModel)]="question" /> Вопрос преподавателю</label
          ><button class="primary" [disabled]="!note.trim()" (click)="save()">Сохранить</button>
        </div>
      </section>
    }
    <div
      class="paper"
      (pointerdown)="down($event)"
      (pointermove)="move($event)"
      (pointerup)="up($event)"
      (pointercancel)="pointers.clear()"
      (dblclick)="zoom(scale() > 1 ? 1 : 2)"
      (wheel)="wheel($event)"
    >
      @if (image.isLoading()) {
        <span class="muted">Открываем страницу…</span>
      } @else if (image.error()) {
        <section class="stack">
          <h3>Страница недоступна</h3>
          <span>Загрузите этот раздел или выберите оригинальный PDF.</span
          ><a routerLink="/downloads" class="primary">К загрузкам</a
          ><button class="outline" (click)="image.reload()">Повторить</button>
        </section>
      } @else if (image.hasValue()) {
        <img
          draggable="false"
          [src]="image.value()"
          [alt]="'Страница ' + page()"
          [style.transform]="'translate(' + x() + 'px,' + y() + 'px) scale(' + scale() + ')'"
        />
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
      <form (submit)="$event.preventDefault(); go(+num.value)" class="bar">
        <input
          title="Номер печатной страницы. Обложка 0"
          aria-label="Страница"
          class="short"
          type="number"
          #num
          [value]="page()"
          min="0"
          max="328"
        /><small>/ 328</small>
      </form>
      <button class="icon" aria-label="Уменьшить" (click)="zoom(scale() - 0.5)">
        <i class="pi pi-minus"></i>
      </button>
      <button class="icon" aria-label="Увеличить" (click)="zoom(scale() + 0.5)">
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
  study = inject(StudyService);
  private router = inject(Router);
  private renderer = inject(DocumentRenderer);
  page = signal(
    Math.max(0, Math.min(328, parseInt(inject(ActivatedRoute).snapshot.params['page'], 10) || 0)),
  );
  section = computed(() => sectionAt(this.page()));
  focus = signal(false);
  image = resource({
    params: () => this.page(),
    loader: ({ params }) => this.renderer.render(params, 1700),
  });
  writing = false;
  note = '';
  question = false;
  scale = signal(1);
  x = signal(0);
  y = signal(0);
  pointers = new Map<number, PointerEvent>();
  private origin = 0;
  private multi = false;
  constructor() {
    void this.study.put('position', String(this.page()));
  }
  async save() {
    await this.study.addNote({ page: this.page(), text: this.note, question: this.question });
    this.note = '';
    this.writing = false;
  }
  go(p: number) {
    if (!Number.isInteger(p) || p < 0 || p > 328 || this.note.trim()) {
      if (this.note.trim()) this.study.flash('Сначала сохраните заметку');
      return;
    }
    this.page.set(p);
    this.zoom(1);
    void this.router.navigate(['/read', p], { replaceUrl: true });
    void this.study.put('position', String(p));
  }
  zoom(n: number) {
    this.scale.set(Math.max(1, Math.min(5, n)));
    if (this.scale() === 1) {
      this.x.set(0);
      this.y.set(0);
    }
  }
  down(e: PointerEvent) {
    if ((e.target as Element).closest('button,a')) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, e);
    this.multi = this.pointers.size > 1;
    this.origin = e.clientX;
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
      this.zoom((this.scale() * this.distance()) / d);
      return;
    }
    if (this.scale() > 1) {
      const box = e.currentTarget as HTMLElement;
      const limit = (v: number, s: number) => Math.max(-s, Math.min(s, v));
      this.x.set(
        limit(this.x() + e.clientX - prev.clientX, (box.clientWidth * (this.scale() - 1)) / 2),
      );
      this.y.set(
        limit(this.y() + e.clientY - prev.clientY, (box.clientHeight * (this.scale() - 1)) / 2),
      );
    }
  }
  up(e: PointerEvent) {
    if (!this.pointers.delete(e.pointerId)) return;
    const dx = this.origin - e.clientX;
    if (!this.multi && this.scale() === 1 && Math.abs(dx) > 50)
      this.go(this.page() + Math.sign(dx));
  }
  wheel(e: WheelEvent) {
    if (e.ctrlKey) {
      e.preventDefault();
      this.zoom(this.scale() - e.deltaY * 0.01);
    }
  }
  @HostListener('document:keydown', ['$event']) key(e: KeyboardEvent) {
    if ((e.target as HTMLElement).matches('input,textarea')) return;
    if (e.key === 'ArrowRight') this.go(this.page() + 1);
    if (e.key === 'ArrowLeft') this.go(this.page() - 1);
    if (e.key === 'Escape') this.focus.set(false);
  }
  ngOnDestroy() {
    this.renderer.reset();
  }
}
