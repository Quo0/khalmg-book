import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { ClassroomService } from '../../../core/application/classroom.service';
import { InvitationInfo } from '../../../core/domain/cloud';

export function invitationToken() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const setup = fragment.get('setup') || new URLSearchParams(location.search).get('setup');
  return setup ? 'setup.' + setup : fragment.get('invite') || '';
}

type Step = 'opening' | 'email' | 'sent' | 'login' | 'password' | 'review' | 'invalid';
function messageFor(error: unknown) {
  const code = (error as { code?: string })?.code?.split('/').pop();
  switch (code) {
    case 'permission-denied':
    case 'invalid-argument':
      return 'Проверьте, что это приглашение отправили на вашу почту. Если ссылка устарела, попросите новую.';
    case 'already-exists':
      return 'У вас уже есть аккаунт. Войдите с паролем.';
    case 'wrong-password':
    case 'user-not-found':
    case 'invalid-credential':
      return 'Проверьте почту и пароль. Если забыли пароль, восстановите его по почте.';
    case 'invalid-email':
      return 'Проверьте адрес электронной почты.';
    case 'weak-password':
    case 'password-does-not-meet-requirements':
      return 'Попробуйте более длинный пароль с буквами и цифрами.';
    case 'expired-action-code':
    case 'invalid-action-code':
      return 'Эта ссылка из письма устарела или уже использована. Войдите с паролем или запросите новое письмо.';
    case 'too-many-requests':
    case 'resource-exhausted':
      return 'Слишком много попыток. Подождите несколько минут и попробуйте снова.';
    case 'user-disabled':
      return 'Доступ к аккаунту приостановлен. Обратитесь к администратору.';
    case 'network-request-failed':
    case 'internal-error':
    case 'unavailable':
    case 'deadline-exceeded':
    case 'internal':
      return 'Сервис не ответил. Проверьте подключение и повторите попытку.';
    default:
      return !code && error instanceof Error && /^[А-ЯЁ]/.test(error.message)
        ? error.message
        : 'Не удалось продолжить. Попробуйте ещё раз.';
  }
}

@Component({
  selector: 'kb-access',
  imports: [FormsModule],
  templateUrl: './access.html',
  styles: `
    .compact {
      max-width: 500px;
      overflow-wrap: anywhere;
    }
    h1 {
      font-size: clamp(30px, 3.6vw, 40px);
    }
    [role='alert'] {
      color: var(--accent);
      font-weight: 500;
    }
    .primary {
      min-height: 48px;
      height: auto;
      white-space: normal;
    }
    .link {
      min-height: 36px;
    }
    .eyebrow {
      margin: 0;
    }
    .invitation {
      padding: 20px;
      border-radius: 16px;
      background: var(--mint);
      color: var(--green);
    }
    .invitation .eyebrow {
      color: inherit;
    }
    .invitation h1 {
      margin: 8px 0;
      font-size: clamp(27px, 5vw, 35px);
    }
  `,
})
export class Access implements OnInit {
  readonly token = input.required<string>();
  private study = inject(StudyService);
  private classroom = inject(ClassroomService);
  private router = inject(Router);
  private link = '';
  askEmail = false;
  email = '';
  pass = '';
  step = signal<Step>('login');
  working = signal(false);
  error = signal('');
  notice = signal('');
  preview = signal<InvitationInfo | null>(null);
  existing = false;
  resetting = false;
  ngOnInit() {
    if (this.study.auth.signedIn()) {
      this.step.set('review');
      if (this.token()) this.review();
      return;
    }
    if (this.token()) this.open();
  }
  open() {
    this.step.set('opening');
    void this.run(async () => {
      if (this.token().startsWith('setup.') && !this.link) {
        this.link = location.href;
        // The one-time link belongs in memory only.
        await this.router.navigateByUrl(
          '/group#setup=' + encodeURIComponent(this.token().slice(6)),
          { replaceUrl: true },
        );
      }
      const info = await this.classroom.describe(this.token());
      this.preview.set(info);
      this.existing = info.existing;
      if (info.existing) {
        this.link = '';
        this.step.set('login');
        return;
      }
      const email = this.link ? await this.classroom.setupEmail(this.link, this.token()) : null;
      if (email === null) {
        this.link = '';
        this.step.set('email');
        return;
      }
      this.email = email;
      this.askEmail = !email;
      this.step.set('password');
    });
  }
  private async run(action: () => Promise<void>) {
    if (this.working()) return;
    this.working.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      if (!navigator.onLine)
        throw Error('Для входа нужен интернет. Проверьте подключение и повторите попытку.');
      await action();
    } catch (e) {
      if ((e as { code?: string })?.code?.endsWith('/already-exists')) {
        this.existing = true;
        this.link = this.pass = '';
        this.step.set('login');
      }
      this.error.set(messageFor(e));
    } finally {
      this.working.set(false);
    }
  }
  show(step: Step) {
    this.pass = '';
    this.error.set('');
    this.notice.set('');
    this.step.set(step);
  }
  requestEmail(reset = false) {
    void this.run(async () => {
      this.email = this.email.trim();
      if (!this.email) throw Error('Укажите свою почту.');
      this.resetting = reset;
      if (reset) await this.study.auth.reset(this.email);
      else await this.classroom.sendSetup(this.token(), this.email);
      if (this.step() === 'sent') this.notice.set('Письмо запрошено повторно.');
      this.step.set('sent');
    });
  }
  enter() {
    void this.run(async () => {
      if (this.step() === 'password') {
        try {
          await this.classroom.completeSetup(this.token(), this.link, this.email, this.pass);
        } catch (e) {
          if (
            /(expired|invalid)-action-code/.test((e as { code?: string }).code || '') ||
            (e instanceof Error && !('code' in e))
          ) {
            this.link = '';
            this.pass = '';
            this.step.set('invalid');
          }
          throw e;
        }
        this.link = '';
      } else {
        await this.study.auth.login(this.email.trim(), this.pass);
      }
      this.pass = '';
      if (!this.token()) {
        location.reload();
        return;
      }
      this.preview.set(null);
      this.step.set('review');
      await this.classroom.accept(this.token());
    });
  }
  review() {
    void this.run(async () => this.preview.set(await this.classroom.preview(this.token())));
  }
  accept() {
    void this.run(() => this.classroom.accept(this.token()));
  }
  verify() {
    void this.run(async () => {
      await this.study.auth.verifyEmail();
      this.notice.set('Подтвердите адрес по ссылке из письма и повторите попытку.');
    });
  }
  switchAccount() {
    void this.run(async () => {
      await this.study.auth.logout();
      location.reload();
    });
  }
}
