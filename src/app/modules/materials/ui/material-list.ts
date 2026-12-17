import { Component, computed, inject, input } from '@angular/core';
import { ClassroomService } from '../../../core/application/classroom.service';
import { Material } from '../../../core/domain/cloud';
import { MaterialCard } from './material-card';

@Component({
  selector: 'kb-material-list',
  imports: [MaterialCard],
  template: `
    @for (m of items(); track m.group + ':' + m.id) {
      @defer (on viewport) {
        <kb-material-card
          [item]="m"
          [groupName]="showSource() ? names().get(m.group) : undefined"
        />
      } @placeholder {
        <div class="box">
          <b>{{ m.title }}</b>
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 14px;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr));
      align-items: start;
    }
  `,
})
export class MaterialList {
  readonly items = input.required<Material[]>();
  readonly showSource = input(false);
  private readonly classroom = inject(ClassroomService);
  readonly names = computed(() => new Map(this.classroom.groups().map((g) => [g.id, g.title])));
}
