import { Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

export function routeTabs(labels: () => readonly string[], key = 'tab') {
  const route = inject(ActivatedRoute);
  const router = inject(Router);
  const params = toSignal(route.queryParamMap, { requireSync: true });
  const active = computed(() => {
    const i = Number(params().get(key));
    return Number.isInteger(i) && i >= 0 && i < labels().length ? i : 0;
  });
  const select = (i: number) =>
    router.navigate([], {
      relativeTo: route,
      queryParams: { [key]: i || null },
      queryParamsHandling: 'merge',
      scroll: 'manual',
    });
  return { labels, active, select };
}

@Component({
  selector: 'kb-route-tabs',
  host: { class: 'tabs' },
  template: `
    @for (label of tabs().labels(); track label; let i = $index) {
      <button
        [class.active]="tabs().active() === i"
        [attr.aria-pressed]="tabs().active() === i"
        (click)="tabs().select(i)"
      >
        {{ label }}
      </button>
    }
  `,
})
export class RouteTabs {
  readonly tabs = input.required<ReturnType<typeof routeTabs>>();
}
