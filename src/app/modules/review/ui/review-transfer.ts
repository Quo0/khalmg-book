import { Component, inject, input, output, signal, viewChild, ElementRef } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  CardReviewsRepository,
  CardReview,
  Transfer,
  TransferItem,
} from '../../../core/domain/card-reviews';
import { reviewError } from '../../../core/application/card-reviews.service';

@Component({
  selector: 'kb-review-transfer',
  imports: [FormsModule, DatePipe],
  template: ` <div class="bar wrap">
      <button class="action" [disabled]="!selected().length" (click)="open(true)">
        <i class="pi pi-send" aria-hidden="true"></i> Передать на исправление
        @if (selected().length) {
          · {{ selected().length }}
        }
      </button>
      @if (selected().length) {
        <button class="link" (click)="clear.emit()">Снять выбор</button>
      }
      <button class="link" (click)="open(false)">Выданный доступ</button>
    </div>
    <dialog
      #panel
      aria-labelledby="grant-title"
      (close)="reset()"
      (cancel)="busy() ? $event.preventDefault() : null"
    >
      <div class="stack">
        <div class="bar">
          <h2 id="grant-title">{{ issuing ? 'Передать на исправление' : 'Выданный доступ' }}</h2>
          <button class="icon" [disabled]="busy()" aria-label="Закрыть" (click)="panel.close()">
            <i class="pi pi-times"></i>
          </button>
        </div>
        @if (issuing) {
          <p>
            Уберите личные данные и выберите нужные файлы. Подборку можно будет читать один час.
            Новые ответы в неё не попадут.
          </p>
          @for (item of drafts; track item.id) {
            <fieldset class="stack" [disabled]="busy()">
              <legend>
                № {{ item.id.slice(0, 8) }} · {{ item.ticket.card.word }} ·
                {{ item.ticket.category }}
              </legend>
              <textarea
                rows="4"
                aria-label="Передаваемый текст"
                maxlength="8000"
                [(ngModel)]="item.text"
              ></textarea>
              @for (event of item.ticket.history; track $index) {
                @for (f of event.files; track f.id) {
                  <label
                    ><input #box type="checkbox" (change)="toggle(item, f.id, box.checked)" />
                    {{ f.name }}</label
                  >
                }
              }
            </fieldset>
          }
          <button class="primary" [disabled]="busy()" (click)="issue()">
            Разрешить чтение на час
          </button>
        } @else {
          @if (token()) {
            <p>Скопируйте код сейчас. Он даёт доступ к подборке. Не отправляйте его в чат.</p>
            <input
              type="password"
              aria-label="Код для локального инструмента"
              readonly
              [value]="token()"
              (focus)="$any($event.target).select()"
            />
            <button class="action" (click)="copy()">
              {{ copied() ? 'Код скопирован' : 'Скопировать код' }}
            </button>
            <small>В PowerShell из папки проекта</small>
            <code>Get-Clipboard | node tools/card-review.mjs list</code>
          }
          @for (grant of grants(); track grant.id) {
            <div class="bar wrap">
              <span>№ {{ grant.items.join(', ') }} · до {{ grant.expires | date: 'HH:mm' }}</span
              ><button class="outline" [disabled]="busy()" (click)="revoke(grant.id)">
                Отозвать
              </button>
            </div>
          } @empty {
            <p>{{ busy() ? 'Загружаем…' : 'Нет активных разрешений' }}</p>
          }
        }
        @if (error()) {
          <p role="alert">{{ error() }}</p>
        }
      </div>
    </dialog>`,
  styles: [
    `
      @use '../../training/ui/training-controls';
      dialog {
        max-height: 90dvh;
        width: min(560px, 96vw);
        overflow: auto;
      }
      h2 {
        font-size: 24px;
      }
      fieldset {
        margin: 0;
        padding: 12px;
        min-width: 0;
        border: 1px solid var(--line);
        border-radius: 12px;
      }
      label {
        display: flex;
        align-items: center;
        gap: 8px;
        overflow-wrap: anywhere;
      }
      code {
        white-space: normal;
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class ReviewTransfer {
  readonly selected = input.required<CardReview[]>();
  readonly clear = output<void>();
  private readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  private readonly store = inject(CardReviewsRepository);
  readonly token = signal('');
  readonly busy = signal(false);
  readonly copied = signal(false);
  readonly grants = signal<Transfer[]>([]);
  readonly error = signal('');
  drafts: (TransferItem & { ticket: CardReview })[] = [];
  issuing = false;
  reset() {
    this.token.set('');
    this.copied.set(false);
    this.drafts = [];
    this.grants.set([]);
    this.error.set('');
  }
  async open(create: boolean) {
    this.reset();
    this.issuing = create;
    this.panel().nativeElement.showModal();
    if (create) {
      this.drafts = this.selected().map((ticket) => ({
        ticket,
        id: ticket.id,
        version: ticket.version,
        text: [
          ticket.context,
          ticket.history[0].text,
          ticket.suggestion,
          ...ticket.history.slice(1).map((h) => h.text),
        ]
          .filter(Boolean)
          .join('\n\n'),
        files: [],
      }));
    } else {
      this.busy.set(true);
      try {
        this.grants.set(await this.store.transfers());
      } catch (e) {
        this.error.set(reviewError(e));
      } finally {
        this.busy.set(false);
      }
    }
  }
  toggle(item: TransferItem, id: string, checked: boolean) {
    item.files = checked ? [...item.files, id] : item.files.filter((f) => f !== id);
  }
  async issue() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const { token, ...grant } = await this.store.issue(
        this.drafts.map(({ id, version, text, files }) => ({ id, version, text, files })),
      );
      this.issuing = false;
      this.token.set(token);
      this.grants.set([grant]);
      this.clear.emit();
    } catch (e) {
      this.error.set(reviewError(e));
    } finally {
      this.busy.set(false);
    }
  }
  async revoke(id: string) {
    this.busy.set(true);
    try {
      await this.store.revoke(id);
      this.token.set('');
      this.grants.update((items) => items.filter((i) => i.id !== id));
    } catch (e) {
      this.error.set(reviewError(e));
    } finally {
      this.busy.set(false);
    }
  }
  async copy() {
    try {
      await navigator.clipboard.writeText(this.token());
      this.copied.set(true);
    } catch {
      this.error.set('Выделите код и скопируйте его вручную.');
    }
  }
}
