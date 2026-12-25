import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  EnvironmentInjector,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, Scroll } from '@angular/router';
import { TeacherHelp } from '../application/teacher-help';
import { TeacherTour } from '../application/teacher-tour';
import { Workspace } from '../application/workspace';
import { TourContext, tourMessage, tourSteps, tourTitles } from '../domain/teacher-tour';

@Component({
  selector: 'kb-tour-start',
  template: `
    @if (!tour.step()) {
      <button type="button" class="outline" (click)="begin()">
        <i class="pi pi-compass" aria-hidden="true"></i>
        {{ label() }}
      </button>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    button {
      background: var(--mint);
      border: 0;
      color: var(--green);
      min-height: 42px;
      padding: 9px 14px;
    }
  `,
})
export class TourStart {
  readonly tour = inject(TeacherTour);
  readonly launched = output<void>();
  readonly label = computed(() => {
    if (this.tour.saved()) return 'Продолжить тур';
    return this.tour.completed() ? 'Пройти тур заново' : 'Показать первые шаги';
  });

  begin() {
    this.tour.resume();
    this.launched.emit();
  }
}

@Component({
  selector: 'kb-tour-hint',
  templateUrl: './tour-hint.html',
  styleUrl: './tour-hint.scss',
})
export class TourHint {
  readonly screen = input.required<TourContext['screen']>();
  readonly results = input(false);
  readonly tour = inject(TeacherTour);
  readonly help = inject(TeacherHelp);
  private readonly workspace = inject(Workspace);
  private readonly injector = inject(EnvironmentInjector);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  readonly steps = tourSteps;
  readonly titles = tourTitles;
  readonly index = computed(() => tourSteps.findIndex((s) => s === this.tour.step()));
  readonly message = computed(() => {
    const step = this.tour.step();
    return step
      ? tourMessage(step, {
          screen: this.screen(),
          active: !!this.workspace.activeGroups().length,
          hasArchive: !!this.workspace.archivedGroups().length,
          results: this.results(),
        })
      : '';
  });

  constructor() {
    // Angular сбрасывает прокрутку в том же событии Scroll, после подписчиков маршрута.
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (
          event instanceof Scroll &&
          !event.position &&
          !event.anchor &&
          this.tour.step() === 'assignment'
        ) {
          queueMicrotask(() => {
            if (this.heading()?.nativeElement === document.activeElement) this.revealEditor();
          });
        }
      });
    afterRenderEffect(() => {
      const heading = this.heading()?.nativeElement;
      if (!this.tour.step() || !heading || document.querySelector('dialog[open]')) return;
      heading.focus({ preventScroll: true });
      if (!this.revealEditor()) heading.closest('section')?.scrollIntoView({ block: 'nearest' });
    });
  }

  private revealEditor() {
    if (
      this.tour.step() !== 'assignment' ||
      this.screen() !== 'editor' ||
      document.querySelector('dialog[open]')
    )
      return false;
    this.heading()?.nativeElement.closest('section')?.scrollIntoView({ block: 'start' });
    return true;
  }

  stop(finish = false) {
    if (finish) this.tour.finish();
    else this.tour.pause();
    afterNextRender(
      () => {
        const main = document.querySelector('main');
        const target = main?.querySelector<HTMLElement>('kb-tour-start button') ?? main;
        target?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }
}
