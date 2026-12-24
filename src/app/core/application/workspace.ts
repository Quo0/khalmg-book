import { computed, DestroyRef, effect, inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { StudyService } from './study.service';
import { notifications } from '../domain/assignments';
import { feedbackNotices } from '../domain/written-work';
import { groupPlans, studentPlan } from '../domain/journal';
import { availableModes, groupMode, groupsFor, Mode, preferredMode } from '../domain/workspace';

@Injectable({ providedIn: 'root' })
export class Workspace {
  private readonly study = inject(StudyService);
  private readonly router = inject(Router);
  readonly modes = computed(() => availableModes(this.study.user()));
  private readonly key = computed(() => 'kb-mode:' + this.study.user()?.id);
  // Keep the current screen intact until the target route has actually loaded.
  readonly mode = computed(() => {
    const saved = this.router.lastSuccessfulNavigation()?.extras.state?.['kbMode'];
    return preferredMode(this.modes(), saved ?? localStorage.getItem(this.key()));
  });
  readonly student = computed(() => this.mode() === 'student');
  readonly teacher = computed(() => this.mode() === 'teacher');
  readonly admin = computed(() => this.mode() === 'admin');
  readonly groupMode = computed(() => groupMode[this.mode()]);
  readonly groups = computed(() =>
    groupsFor(this.mode(), this.study.user(), this.study.classroom().groups),
  );
  readonly studentGroupLabel = computed(() => {
    if (this.study.user()?.local) return 'Личный план';
    return this.groups().length === 1 && !this.groups()[0].archivedAt ? 'Моя группа' : 'Мои группы';
  });
  readonly activeGroups = computed(() => this.groups().filter((g) => !g.archivedAt));
  readonly archivedGroups = computed(() =>
    this.groups()
      .filter((g) => g.archivedAt)
      .sort((a, b) => b.archivedAt! - a.archivedAt!),
  );
  readonly feedbackNotices = computed(() => {
    const user = this.study.user();
    return this.student() && user && !user.local
      ? feedbackNotices(this.study.classroom(), user.id, this.study.fields())
      : [];
  });
  readonly notices = computed(() =>
    this.student() && !this.study.user()?.local
      ? notifications(
          this.groups(),
          this.study.myWork(),
          this.study.user()?.id ?? '',
          this.study.fields(),
          this.study.now(),
        )
      : [],
  );
  readonly studentPlans = computed(() =>
    this.student()
      ? groupPlans(
          this.groups(),
          this.study.myWork(),
          (a) => this.study.progress(a),
          this.study.now(),
        )
      : [],
  );
  readonly localPlan = computed(() =>
    studentPlan(this.study.myWork(), (a) => this.study.progress(a), this.study.now()),
  );
  readonly materials = computed(() => {
    const ids = new Set(this.groups().map((g) => g.id));
    return this.study.classroom().materials.filter((m) => ids.has(m.group));
  });
  private readonly drafts = new Set<() => boolean>();

  constructor() {
    effect(() => {
      if (this.modes().length > 1) localStorage.setItem(this.key(), this.mode());
    });
  }

  enteringMode(): Mode {
    const mode = this.router.currentNavigation()?.extras.state?.['kbMode'];
    return this.modes().includes(mode) ? mode : this.mode();
  }

  watchDraft(dirty: () => boolean, destroy: DestroyRef) {
    this.drafts.add(dirty);
    destroy.onDestroy(() => this.drafts.delete(dirty));
  }

  canLeaveGroup() {
    return (
      ![...this.drafts].some((dirty) => dirty()) ||
      confirm('Есть несохранённые изменения. Продолжить и потерять черновик?')
    );
  }

  canSwitch(mode: Mode) {
    if (!this.modes().includes(mode)) return false;
    return (
      this.mode() === mode ||
      ![...this.drafts].some((dirty) => dirty()) ||
      confirm('Есть несохранённые изменения. Сменить кабинет и потерять черновик?')
    );
  }
}

export function watchDraft(dirty: () => boolean) {
  inject(Workspace).watchDraft(dirty, inject(DestroyRef));
}
