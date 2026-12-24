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
} from '../domain/cloud';
import { workStatus } from '../domain/journal';
import { currentScore } from '../domain/written-work';
import { StudyService } from './study.service';
import { Workspace } from './workspace';

@Injectable({ providedIn: 'root' })
export class ClassroomService {
  private workspace = inject(Workspace);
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
    if (!user || !this.study.online() || !this.canTeach() || this.workspace.student()) return;
    const seq = ++this.sequence;
    const [list, directory] = await Promise.all([
      this.invites!.list(),
      this.workspace.admin() ? this.admin!.list() : undefined,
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
    location.replace(
      group ? '/group?mode=learn&group=' + encodeURIComponent(group) : '/group?mode=teach',
    );
  }
  score(a: Assignment, student: string) {
    const data = this.study.classroom();
    const member = data.groups.find((g) => g.id === a.group)?.members.find((m) => m.id === student);
    return (
      member &&
      currentScore(
        a,
        member,
        data.scores.find(
          (s) => s.group === a.group && s.assignment === a.id && s.student === student,
        ),
      )
    );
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
