import { Component, computed, inject } from '@angular/core';
import { CardReviewsService, ReviewCoverage } from '../../../core/application/card-reviews.service';
import { reviewSection } from '../../../core/domain/card-reviews';
import { catalog, lessons } from '../../books/domain/book';
import { reviewProgress } from './review-progress';

@Component({
  selector: 'kb-lesson-coverage',
  providers: [ReviewCoverage],
  template: `
    <details class="box">
      <summary class="link">Проверка уроков</summary>
      @if (coverage.checked.isLoading() || reviews.loading()) {
        <small role="status">Загружаем сводку…</small>
      } @else if (coverage.checked.hasValue() && !reviews.error()) {
        <small
          >Уникальные карточки всех преподавателей. В замечания входят и упражнения. Учтены
          обращения, которые ещё хранятся в системе.</small
        >
        <button class="link" (click)="refresh()">Обновить сводку</button>
        <div>
          <table>
            <thead>
              <tr>
                <th>Урок</th>
                <th>Проверено</th>
                <th>Открыто</th>
                <th>Исправлено</th>
              </tr>
            </thead>
            <tbody>
              @for (r of rows(); track r.lesson) {
                <tr>
                  <th scope="row">{{ r.lesson }}</th>
                  <td>{{ r.reviewed }} / {{ r.total }}</td>
                  <td>{{ r.issues }}</td>
                  <td>{{ r.fixed }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else if (coverage.checked.error() || reviews.error()) {
        <button class="link" (click)="refresh()">Повторить загрузку сводки</button>
      } @else {
        <small>Для загрузки отметок нужно подключение к сети.</small>
      }
    </details>
  `,
  styles: `
    div {
      overflow: auto;
      max-height: 45vh;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
    }
    th,
    td {
      padding: 8px;
      border-bottom: 1px solid var(--line);
    }
    thead {
      position: sticky;
      top: 0;
      background: var(--paper);
    }
    small {
      display: block;
      margin: 12px 0;
    }
  `,
})
export class LessonCoverage {
  readonly coverage = inject(ReviewCoverage);
  readonly reviews = inject(CardReviewsService);
  refresh() {
    this.coverage.checked.reload();
    void this.reviews.refresh();
  }
  readonly rows = computed(() => {
    const checked = this.coverage.checked.value() ?? new Set<string>();
    return lessons.map(({ lesson }) => {
      const words = catalog.filter((w) => w.lesson === lesson);
      const tickets = this.reviews
        .items()
        .filter((t) => t.kind === 'remark' && t.card.lesson === lesson);
      return {
        lesson,
        total: words.length,
        reviewed: reviewProgress(words, checked, tickets).reviewed,
        issues: tickets.filter((t) => reviewSection(t.status) === 'open').length,
        fixed: tickets.filter((t) => t.status === 'fixed').length,
      };
    });
  });
}
