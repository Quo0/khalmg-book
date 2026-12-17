import { computed, inject, Injectable, signal } from '@angular/core';
import {
  AdministrationRepository,
  Assignment,
  canTeach,
  Directory,
  Group,
  Invitation,
  InvitationsRepository,
  InviteRequest,
  ManagementAction,
  Summary,
} from '../domain/cloud';
import { StudyService } from './study.service';

export function workStatus(a: Assignment, score: Summary | undefined, now: number) {
  if (score && score.count === a.words.length && score.tasks.length === a.tasks.length)
    return 'Выполнено';
  if (now > new Date(a.deadline + 'T23:59:59.999').getTime()) return 'Просрочено';
  return score?.count || score?.tasks.length ? 'В процессе' : 'Не начато';
}
@Injectable({ providedIn: 'root' })
export class ClassroomService {
  private study = inject(StudyService);
  private admin = inject(AdministrationRepository, { optional: true });
  private invites = inject(InvitationsRepository, { optional: true });
  readonly directory = signal<Directory>({ users: [], events: [] });
  readonly invitations = signal<Invitation[]>([]);
  readonly issuing = signal(false);
  readonly canTeach = computed(() => canTeach(this.study.user()));
  readonly groups = computed(() => this.study.classroom().groups);
  readonly pending = computed(() =>
    this.invitations().filter((i) => i.status === 'pending' && i.expires > this.study.now()),
  );
  private sequence = 0;
  async refresh() {
    const user = this.study.user();
    if (!user || !this.study.online() || !this.canTeach()) return;
    const seq = ++this.sequence;
    const [list, directory] = await Promise.all([
      this.invites!.list(),
      user.admin ? this.admin!.list() : undefined,
    ]);
    if (seq !== this.sequence) return;
    this.invitations.set(list.sort((a, b) => b.createdAt - a.createdAt));
    if (directory) this.directory.set(directory);
  }
  async change(d: ManagementAction) {
    await this.admin!.change(d);
    if (d.action === 'rename') {
      location.reload();
      return;
    }
    await this.study.sync();
    await this.refresh();
    this.study.flash('Изменения сохранены');
  }
  async issue(request: InviteRequest) {
    this.issuing.set(true);
    try {
      const token = await this.invites!.create(request);
      void this.study.run(() => this.refresh());
      return location.origin + '/group#invite=' + token;
    } finally {
      this.issuing.set(false);
    }
  }
  async revoke(id: string) {
    await this.invites!.revoke(id);
    await this.refresh();
  }
  describe(token: string) {
    return this.invites!.describe(token);
  }
  sendSetup(token: string, email: string) {
    return this.invites!.sendSetup(token, email.trim());
  }
  setupEmail(link: string, token: string) {
    return this.invites!.setupEmail(link, token);
  }
  completeSetup(token: string, link: string, email: string, password: string) {
    return this.invites!.completeSetup(token, link, email.trim(), password);
  }
  preview(token: string) {
    return this.invites!.preview(token);
  }
  async accept(token: string) {
    const group = await this.invites!.accept(token);
    location.replace(group ? '/group?learn=true&group=' + encodeURIComponent(group) : '/group');
  }
  score(a: Assignment, student: string) {
    return this.study
      .classroom()
      .scores.find((s) => s.group === a.group && s.assignment === a.id && s.student === student);
  }
  results(g: Group, student: string) {
    return this.study
      .classroom()
      .work.filter((a) => a.group === g.id)
      .map((a) => {
        const score = this.score(a, student);
        return { a, score, status: workStatus(a, score, this.study.now()) };
      });
  }
}
