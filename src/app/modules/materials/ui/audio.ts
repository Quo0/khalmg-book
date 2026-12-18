import { Component, computed, inject } from '@angular/core';
import { Player } from '../application/player';
import { Workspace } from '../../../core/application/workspace';
import { StudyService } from '../../../core/application/study.service';
@Component({
  selector: 'kb-audio',
  template: ` @if (p.title()) {
    <aside class="box player">
      <div class="bar">
        <b>{{ p.title() }}</b><button aria-label="Закрыть плеер" (click)="p.stop()">
          <i class="pi pi-times"></i>
        </button>
      </div>
      <input
        aria-label="Позиция"
        class="seek"
        type="range"
        min="0"
        [max]="p.duration()"
        [value]="p.time()"
        #range
        (input)="p.seek(+range.value)"
      />
      <div class="bar wrap">
        <small>{{ time(p.time()) }} / {{ time(p.duration()) }}</small>
        <button (click)="p.seek(p.time() - 10)">−10</button
        ><button (click)="p.toggle()" aria-label="Воспроизведение">
          <i [class]="p.playing() ? 'pi pi-pause' : 'pi pi-play'"></i></button
        ><button (click)="p.seek(p.time() + 10)">+10</button>
        <select
          aria-label="Скорость"
          class="short"
          [value]="p.rate()"
          #speed
          (change)="p.speed(+speed.value)"
        >
          @for (r of [0.5, 0.75, 1, 1.25, 1.5, 2]; track r) {
            <option [value]="r">{{ r }}×</option>
          }
        </select>
        <button (click)="p.loop()">
          {{ p.b() != null ? 'Сброс' : p.a() != null ? 'B' : 'A–B' }}
        </button>
        @if (workspace.student()) {
          <button aria-label="Маркер" (click)="mark()"><i class="pi pi-flag"></i></button>
        }
      </div>
      @if (workspace.student() && marks().length) {
        <div class="bar wrap">
          @for (m of marks(); track m) {
            <button class="link" (click)="p.seek(m)">{{ time(m) }}</button>
          }
        </div>
      }
    </aside>
  }`,
})
export class AudioPanel {
  readonly workspace = inject(Workspace);
  p = inject(Player);
  study = inject(StudyService);
  prefix = computed(() => 'mark:' + this.p.key() + ':');
  marks = computed(() =>
    Object.keys(this.study.fields())
      .filter((k) => k.startsWith(this.prefix()))
      .map((k) => Number(k.slice(this.prefix().length)))
      .sort((a, b) => a - b),
  );
  mark() {
    void this.study.put(this.prefix() + Math.floor(this.p.time()), '1');
  }
  time(s: number) {
    return Number.isFinite(s)
      ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
      : '—';
  }
}
