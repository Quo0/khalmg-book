import { Component, computed, input } from '@angular/core';
import { JournalResult } from '../../../core/domain/journal';

@Component({
  selector: 'button[kbResult]',
  host: {
    '[attr.aria-label]': 'label()',
    '[class.late]': "kbResult().status==='Просрочено'",
    '[class.done]': "kbResult().status==='Выполнено'",
  },
  template: `
    @let r = kbResult();
    @let words = r.a.words.length;
    @let tasks = r.a.tasks.length;
    @let count = r.score?.count || 0;
    @let checked = r.score?.tasks?.length || 0;
    @if (r.score?.pending) {
      <small>Ожидаем синхронизацию</small>
    } @else if (!words && !tasks) {
      <small>Без содержимого</small>
    } @else {
      <span class="values">
        @if (r.status === 'Выполнено') {
          <b><i class="pi pi-check" aria-hidden="true"></i> Готово</b>
        } @else if (words) {
          <span
            ><b>{{ count }}</b
            >/{{ words }} <span class="unit">слов</span></span
          >
        } @else {
          <span>Пункты {{ checked }}/{{ tasks }}</span>
        }
        @if (words && tasks) {
          <small
            ><i
              aria-hidden="true"
              [class]="checked === tasks ? 'pi pi-check-square' : 'pi pi-list-check'"
            ></i>
            {{ checked }}/{{ tasks }}</small
          >
        }
      </span>
      <progress
        [value]="words ? count : checked"
        [max]="words || tasks"
        aria-hidden="true"
      ></progress>
      @if (r.status === 'Просрочено') {
        <span class="overdue">Просрочено</span>
      }
    }
    @if (writtenStatus()) {
      <small>{{ writtenStatus() }}</small>
    }
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      text-align: left;
      font-size: 15px;
      line-height: 1.35;
      font-variant-numeric: tabular-nums;
      min-height: 44px;
    }
    .values {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
    }
    small,
    .pi,
    .overdue {
      font-size: 13px;
    }
    progress {
      display: block;
      height: 5px;
      margin-top: 8px;
      background: var(--line);
    }
    progress::-webkit-progress-bar {
      background: var(--line);
    }
    :host(.done) {
      color: var(--green);
    }
    :host(.late),
    .overdue {
      color: var(--accent);
    }
    :host(.late) progress {
      accent-color: var(--accent);
    }
    :host(.late) progress::-webkit-progress-value {
      background: var(--accent);
    }
    .overdue {
      display: block;
      margin-top: 4px;
      font-weight: 600;
    }
    @media (max-width: 369px), (min-width: 761px) and (max-width: 940px) {
      .unit {
        display: none;
      }
    }
    @media (max-width: 580px) {
      :host {
        font-size: 14px;
      }
      small,
      .pi {
        font-size: 12px;
      }
    }
  `,
})
export class JournalCell {
  readonly kbResult = input.required<JournalResult>();
  readonly writtenStatus = computed(() => {
    const { a, score } = this.kbResult();
    if (!a.written) return '';
    return score?.written?.commentedAt
      ? 'Есть комментарий'
      : score?.written
        ? 'Отправлено'
        : 'Не отправлено';
  });
  readonly label = computed(() => {
    const { member, a, status, score } = this.kbResult();
    return [
      member.name,
      a.title,
      status,
      this.writtenStatus(),
      a.words.length ? 'Слова ' + (score?.count || 0) + ' из ' + a.words.length : '',
      a.tasks.length ? 'Пункты ' + (score?.tasks.length || 0) + ' из ' + a.tasks.length : '',
    ]
      .filter(Boolean)
      .join(' · ');
  });
}
