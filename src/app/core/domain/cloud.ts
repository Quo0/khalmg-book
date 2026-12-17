import { Change, Direction } from '../../modules/training/domain/study';

export interface Profile {
  id: string;
  name: string;
  admin: boolean;
  teacher: boolean;
  local: boolean;
}
export interface Member {
  id: string;
  name: string;
}
export interface Group {
  id: string;
  title: string;
  teacher: string;
  members: Member[];
}
export interface Assignment {
  id: string;
  group: string;
  title: string;
  lesson: number;
  words: string[];
  direction: Direction;
  tasks: string[];
  deadline: string;
}
export function taskKey(assignment: Assignment, index: number) {
  const prefix = assignment.group === 'local' ? '' : assignment.group + ':';
  return 'task:' + prefix + assignment.id + ':' + index;
}
export interface Summary {
  assignment: string;
  student: string;
  count: number;
  tasks: number[];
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
export interface Classroom {
  groups: Group[];
  work: Assignment[];
  scores: (Summary & { group: string })[];
  materials: Material[];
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
  abstract login(email: string, pass: string, register?: boolean): Promise<void>;
  abstract reset(email: string): Promise<void>;
  abstract logout(): Promise<void>;
  abstract createMember(
    email: string,
    name: string,
    teacher: boolean,
    group: string,
  ): Promise<void>;
}
export abstract class RemoteReviewsRepository {
  abstract exchange(
    owner: string,
    changes: Change[],
  ): Promise<{ changes: Change[]; confirm: () => void }>;
}
export abstract class GroupsRepository {
  abstract load(user: Profile): Promise<Classroom>;
  abstract create(title: string): Promise<void>;
  abstract invite(group: string): Promise<string>;
  abstract join(token: string): Promise<void>;
  abstract publish(work: Assignment): Promise<void>;
  abstract report(group: string, data: Summary): Promise<void>;
  abstract attach(data: Material, file?: File): Promise<void>;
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
