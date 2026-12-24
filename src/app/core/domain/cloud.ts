import { Change, Direction } from '../../modules/training/domain/study';

export type AccountStatus = 'active' | 'blocked' | 'pending';
export interface Inviter {
  id: string;
  name: string;
  role: string;
}
export interface Profile {
  status?: AccountStatus;
  createdAt?: number;
  email?: string;
  invitedBy?: Inviter;
  authPending?: boolean;
  id: string;
  name: string;
  admin: boolean;
  teacher: boolean;
  local: boolean;
}
export interface Membership {
  invitedBy?: Inviter;
  joinedAt?: number;
  id: string;
  name: string;
}
export interface Group {
  id: string;
  archivedAt?: number;
  title: string;
  teacher: string;
  teacherEpoch?: number;
  teacherName?: string;
  members: Membership[];
}
export function canTeach(user: Profile | null, group?: Group): boolean {
  if (!user || user.local || user.status !== 'active') return false;
  return user.admin === true || (user.teacher === true && (!group || group.teacher === user.id));
}
export function canPublish(user: Profile | null, group: Group): boolean {
  return !group.archivedAt && canTeach(user, group);
}
export interface AssignmentMessage {
  comment: string;
  changes: string[];
}
export interface AssignmentNotice extends AssignmentMessage {
  id: string;
  kind: 'new' | 'edit';
  teacher: string;
  at: number;
}
export type QuestionKind = 'check' | 'written' | 'audio';
export interface Question {
  id: string;
  kind: QuestionKind;
}
export interface TaskSection {
  id: string;
  title: string;
  blocks: Question[];
}
export interface Assignment {
  notice?: AssignmentNotice;
  id: string;
  group: string;
  title: string;
  lesson: number;
  lessons?: number[];
  materialIds?: string[];
  taskIds?: string[];
  sections?: TaskSection[];
  // P70 compatibility. IDs of all answers credited only by the server, including recordings.
  written?: { instruction: string; taskIds: string[] };
  revision?: number;
  archivedAt?: number;
  completedAt?: number;
  deletedAt?: number;
  createdAt?: number;
  words: string[];
  direction: Direction;
  tasks: string[];
  deadline: string;
}
export function taskKey(assignment: Assignment, index: number) {
  const prefix = assignment.group === 'local' ? '' : assignment.group + ':';
  return 'task:' + prefix + assignment.id + ':' + (assignment.taskIds?.[index] ?? index);
}
export type AssignmentAction = 'edit' | 'delete' | 'restore' | 'archive' | 'reopen';
export interface AssignmentProgress {
  written?: { joinedAt: number; submittedAt: number; commentedAt?: number };
  pending?: boolean;
  revision?: number;
  updatedAt?: number;
  assignment: string;
  student: string;
  count: number;
  tasks: number[];
}
export type Summary = AssignmentProgress;
export interface InviteRequest {
  role: 'teacher' | 'student';
  email: string;
  name: string;
  group: string;
}
export interface Invitation extends InviteRequest {
  id: string;
  invitedBy: Inviter;
  title: string;
  expires: number;
  createdAt: number;
  status: 'pending' | 'revoked' | 'accepted' | 'expired';
}
export interface InvitationInfo {
  role: InviteRequest['role'];
  title: string;
  invitedBy: Pick<Inviter, 'name' | 'role'>;
}
export interface InvitationEntry extends InvitationInfo {
  existing: boolean;
  expires: number;
}
export interface AuditEntry {
  actor: Inviter;
  action: string;
  target: string;
  group: string;
  at: number;
}
export interface Directory {
  users: Profile[];
  events: AuditEntry[];
}
export type ManagementAction =
  | { action: 'archive' | 'restore'; group: string }
  | { action: 'remove' | 'transfer'; id: string; group: string }
  | { action: 'enrol'; group: string }
  | { action: 'block'; id: string; blocked: boolean }
  | { action: 'rename'; name: string };
export abstract class InvitationsRepository {
  abstract create(d: InviteRequest): Promise<string>;
  abstract list(): Promise<Invitation[]>;
  abstract describe(token: string): Promise<InvitationEntry>;
  abstract sendSetup(token: string, email: string): Promise<void>;
  abstract setupEmail(link: string, token: string): Promise<string | null>;
  abstract completeSetup(
    token: string,
    link: string,
    email: string,
    password: string,
  ): Promise<void>;
  abstract accept(token: string): Promise<string>;
  abstract preview(token: string): Promise<InvitationInfo>;
  abstract revoke(id: string): Promise<void>;
}
export abstract class AdministrationRepository {
  abstract list(): Promise<Directory>;
  abstract change(action: ManagementAction): Promise<void>;
}
export abstract class ProgressRepository {
  abstract report(group: string, data: Summary): Promise<void>;
}
export interface Material {
  id: string;
  group: string;
  lesson: number;
  title: string;
  url: string;
  mime: string;
  path: string;
}
export interface WordAudio {
  source?: 'book';
  group: string;
  word: string;
  id: string;
  author: string;
  name: string;
  publishedAt: number;
}
export interface Classroom {
  groups: Group[];
  work: Assignment[];
  trash?: Assignment[];
  scores: (Summary & { group: string })[];
  materials: Material[];
  // Snapshots stored before pronunciation sharing have no recordings.
  wordAudio?: WordAudio[];
  bookAudio?: WordAudio[];
}
export const emptyClass = (): Classroom => ({ groups: [], work: [], scores: [], materials: [] });
export class ActiveProfile {
  private profile?: Profile;
  set(user: Profile) {
    this.profile = user;
  }
  require() {
    if (!this.profile) throw Error('Сначала войдите в профиль');
    return this.profile;
  }
}
export abstract class AuthRepository {
  abstract current(onSessionEnd: () => void): Promise<Profile | null>;
  abstract verifyEmail(): Promise<void>;
  abstract login(email: string, pass: string): Promise<void>;
  abstract reset(email: string): Promise<void>;
  abstract logout(): Promise<void>;
  abstract signedIn(): boolean;
}
export abstract class RemoteReviewsRepository {
  abstract exchange(
    owner: string,
    changes: Change[],
  ): Promise<{ changes: Change[]; confirm: () => void }>;
}
export abstract class GroupsRepository {
  abstract load(user: Profile): Promise<Classroom>;
  abstract create(title: string, requestId: string): Promise<string>;
  abstract publish(work: Assignment, message?: AssignmentMessage): Promise<void>;
  abstract recall(work: Assignment, draftId?: string): Promise<void>;
  abstract changeAssignments(
    action: AssignmentAction,
    group: string,
    items: Assignment[],
    message?: AssignmentMessage,
  ): Promise<void>;
  abstract attach(data: Material, file?: File): Promise<void>;
  abstract publishWordAudio(group: string, word: string, id: string, file: File): Promise<void>;
}
export abstract class FileStorage {
  abstract get(path: string): Promise<Blob>;
  abstract put(path: string, file: Blob): Promise<void>;
}
export const localProfile: Profile = {
  id: 'local',
  name: 'Личный профиль',
  admin: false,
  teacher: false,
  local: true,
};
