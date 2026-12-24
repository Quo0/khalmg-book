import { computed, inject, Injectable, linkedSignal } from '@angular/core';
import { savedStep, TourStep, tourSteps } from '../domain/teacher-tour';
import { StudyService } from './study.service';
import { Workspace } from './workspace';

@Injectable({ providedIn: 'root' })
export class TeacherTour {
  private readonly study = inject(StudyService);
  private readonly workspace = inject(Workspace);
  private readonly key = computed(() => {
    const id = this.workspace.teacher() && this.study.user()?.id;
    return id ? 'kb-teacher-tour:v1:' + id : null;
  });
  private readonly fallback = new Map<string, TourStep | null>();
  private readonly active = linkedSignal<TourStep | null>(() => {
    this.key();
    return null;
  });
  private readonly checkpoint = linkedSignal(() => {
    const key = this.key();
    if (!key) return null;
    if (this.fallback.has(key)) return this.fallback.get(key) ?? null;
    try {
      return savedStep(localStorage.getItem(key));
    } catch {
      return null;
    }
  });
  readonly step = this.active.asReadonly();
  readonly saved = this.checkpoint.asReadonly();

  start() {
    this.show(tourSteps[0]);
  }
  resume() {
    this.show(this.saved() ?? tourSteps[0]);
  }
  back() {
    const step = this.step();
    if (step) this.show(tourSteps[tourSteps.indexOf(step) - 1] ?? step);
  }
  next() {
    const step = this.step();
    if (step) this.show(tourSteps[tourSteps.indexOf(step) + 1] ?? null);
  }
  skip() {
    this.next();
  }
  pause() {
    this.active.set(null);
  }
  finish() {
    this.show(null);
  }

  // При перезагрузке или смене кабинета шаг доступен только по «Продолжить».
  private show(step: TourStep | null) {
    const key = this.key();
    if (!key) return;
    this.active.set(step);
    this.checkpoint.set(step);
    try {
      if (step) localStorage.setItem(key, step);
      else localStorage.removeItem(key);
      this.fallback.delete(key);
    } catch {
      this.fallback.set(key, step);
    }
  }
}
