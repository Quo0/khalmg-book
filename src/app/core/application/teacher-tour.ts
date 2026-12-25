import { computed, inject, Injectable, linkedSignal } from '@angular/core';
import { savedStep, TourStep, tourSteps } from '../domain/teacher-tour';
import { StudyService } from './study.service';
import { Workspace } from './workspace';

interface TourProgress {
  step: TourStep | null;
  completed: boolean;
}

const initial: TourProgress = { step: null, completed: false };

@Injectable({ providedIn: 'root' })
export class TeacherTour {
  private readonly study = inject(StudyService);
  private readonly workspace = inject(Workspace);
  private readonly key = computed(() => {
    const id = this.workspace.teacher() && this.study.user()?.id;
    return id ? 'kb-teacher-tour:v1:' + id : null;
  });
  private readonly fallback = new Map<string, TourProgress>();
  private readonly active = linkedSignal<TourStep | null>(() => {
    this.key();
    return null;
  });
  private readonly progress = linkedSignal(() => {
    const key = this.key();
    if (!key) return initial;
    const fallback = this.fallback.get(key);
    if (fallback) return fallback;
    try {
      return {
        step: savedStep(localStorage.getItem(key)),
        completed: localStorage.getItem(key + ':completed') === '1',
      };
    } catch {
      return initial;
    }
  });
  readonly step = this.active.asReadonly();
  readonly saved = computed(() => this.progress().step);
  readonly completed = computed(() => this.progress().completed);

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
    if (this.step()) this.show(null);
  }

  // При перезагрузке или смене кабинета шаг доступен только по «Продолжить».
  private show(step: TourStep | null) {
    const key = this.key();
    if (!key) return;
    // Пауза повторного тура не должна возвращать приглашение в «Мои группы».
    const progress = { step, completed: step === null || this.completed() };
    this.active.set(step);
    this.progress.set(progress);
    try {
      if (step) localStorage.setItem(key, step);
      else localStorage.removeItem(key);
      if (progress.completed) localStorage.setItem(key + ':completed', '1');
      this.fallback.delete(key);
    } catch {
      this.fallback.set(key, progress);
    }
  }
}
