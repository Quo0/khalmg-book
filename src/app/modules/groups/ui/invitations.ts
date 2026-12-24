import { watchDraft } from '../../../core/application/workspace';
import { Component, computed, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ClassroomService } from '../../../core/application/classroom.service';
import { StudyService } from '../../../core/application/study.service';
import { InviteRequest } from '../../../core/domain/cloud';

@Component({
  selector: 'kb-invitations',
  imports: [DatePipe, FormsModule],
  styles: [
    ':host{display:block;min-width:0;overflow-wrap:anywhere} article{border-top:1px solid var(--line);padding-top:16px}',
  ],
  template: ` <section class="stack">
    <h2>{{ group() ? 'Пригласить ученика' : 'Пригласить преподавателя' }}</h2>
    <form
      ngNativeValidate
      class="stack"
      (submit)="
        $event.preventDefault();
        issue({ name, email, role: group() ? 'student' : 'teacher', group: group() })
      "
    >
      <input
        placeholder="Имя"
        data-tour-target="invite"
        aria-label="Имя"
        [(ngModel)]="name"
        name="name"
        required
        maxlength="100"
      />
      <input
        placeholder="Электронная почта"
        aria-label="Электронная почта"
        [(ngModel)]="email"
        name="email"
        required
        type="email"
        maxlength="254"
      />
      <button
        class="primary"
        [disabled]="service.issuing() || !study.online() || !name.trim() || !email.trim()"
      >
        Создать приглашение на 24 часа
      </button>
      <small
        >Отправьте ссылку лично. Она действует 24 часа для указанной почты. Приглашение по почте не
        отправляется.</small
      >
    </form>
    @if (link(); as entry) {
      @if (entry.scope === group()) {
        <b>Ссылка для {{ entry.email }}</b>
        <input
          [value]="entry.url"
          aria-label="Ссылка на приглашение"
          readonly
          (focus)="$any($event.target).select()"
        />
        <button class="primary" (click)="copy(entry.message, 'Приглашение скопировано')">
          Скопировать текст со ссылкой
        </button>
        <button class="outline" (click)="copy(entry.url)">Скопировать ссылку</button>
      }
    }
    @for (i of items(); track i.id) {
      <article class="stack">
        <div>
          <b>{{ i.name }} · {{ i.title || 'Преподаватель' }}</b>
          <p>{{ i.email }}</p>
          <small
            >Пригласил(а) {{ i.invitedBy.name }} ·
            {{ i.createdAt | date: 'dd.MM.yyyy HH:mm' }}</small
          >
        </div>
        @if (i.status === 'pending' && i.expires > study.now()) {
          @if (archived().has(i.group)) {
            <p>Группа завершена. Вступление приостановлено.</p>
          } @else {
            <p>Действует до {{ i.expires | date: 'dd.MM HH:mm' }}</p>
          }
          <button class="link" (click)="revoke(i.id)">Отозвать приглашение</button>
        } @else {
          <small>{{
            i.status === 'accepted' ? 'Принято' : i.status === 'revoked' ? 'Отозвано' : 'Срок истёк'
          }}</small>
          @if (i.status !== 'accepted' && !archived().has(i.group)) {
            <button class="link" [disabled]="service.issuing()" (click)="issue(i)">
              Выдать новую ссылку
            </button>
          }
        }
      </article>
    }
  </section>`,
})
export class Invitations {
  constructor() {
    watchDraft(() => !!(this.name.trim() || this.email.trim()));
  }

  group = input('');
  service = inject(ClassroomService);
  readonly archived = computed(
    () =>
      new Set(
        this.service
          .groups()
          .filter((g) => g.archivedAt)
          .map((g) => g.id),
      ),
  );
  study = inject(StudyService);
  name = '';
  email = '';
  link = signal<{ url: string; email: string; scope: string; message: string } | null>(null);
  items = computed(() =>
    this.service.invitations().filter((i) => !this.group() || i.group === this.group()),
  );
  issue({ name, email, role, group }: InviteRequest) {
    const scope = this.group();
    void this.study.run(async () => {
      const url = await this.service.issue({ name, email, role, group });
      const title = this.service.groups().find((g) => g.id === group)?.title;
      const invitation =
        role === 'student'
          ? 'Приглашаю вас в группу' + (title ? ' «' + title + '»' : '') + ' в Хальмг book.'
          : 'Приглашаю вас преподавать в Хальмг book.';
      const message = [
        'Здравствуйте, ' + name.trim() + '!',
        invitation,
        'Откройте личную ссылку в течение 24 часов. Если у вас уже есть аккаунт, войдите в него. Все группы и прогресс сохранятся.',
        url,
      ].join('\n\n');
      this.link.set({ url, email, scope, message });
      this.name = this.email = '';
    });
  }
  revoke(id: string) {
    void this.study.run(async () => {
      await this.service.revoke(id);
      this.link.set(null);
    });
  }
  copy(text: string, notice = 'Ссылка скопирована') {
    void this.study.run(async () => {
      await navigator.clipboard.writeText(text);
      this.study.flash(notice);
    });
  }
}
