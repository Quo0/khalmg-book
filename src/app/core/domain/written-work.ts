import type { Assignment, Group, Membership, Summary, Classroom } from './cloud';

export function feedbackNotices(data: Classroom, student: string, fields: Record<string, string>) {
  return data.scores
    .flatMap((s) => {
      if (s.student !== student || !s.written?.commentedAt) return [];
      const group = data.groups.find((g) => g.id === s.group);
      const member = group?.members.find((m) => m.id === student);
      const a = data.work.find((w) => w.group === s.group && w.id === s.assignment);
      if (!group || !member || !a?.written || !currentScore(a, member, s)) return [];
      const at = s.written.commentedAt;
      const key = ['feedback', group.id, a.id, s.written.joinedAt, at].join(':');
      return [{ a, group: group.title, at, key, unread: fields[key] !== '1' }];
    })
    .sort((l, r) => Number(r.unread) - Number(l.unread) || r.at - l.at);
}

export interface WorkTarget {
  group: string;
  assignment: string;
  student: string;
  joinedAt: number;
  teacher: string;
  teacherEpoch: number;
  revision: number;
}
export interface WorkLine {
  taskId: string;
  text: string;
}
export interface WorkClip {
  taskId: string;
  blob: Blob;
}
export interface WriteRequest extends WorkTarget {
  requestId: string;
  lines: WorkLine[];
  clips?: WorkClip[];
}
export interface Submission extends WorkTarget {
  clips?: WorkClip[];
  submitId?: string;
  answers: WorkLine[];
  comments: WorkLine[];
  submittedAt: number;
  commentedAt?: number;
}
export abstract class WrittenWorkRepository {
  abstract get(target: WorkTarget): Promise<Submission | null>;
  abstract submit(request: WriteRequest): Promise<Submission>;
  abstract comment(request: WriteRequest): Promise<Submission>;
}
export abstract class WrittenDrafts {
  abstract load(target: WorkTarget): Promise<WriteRequest | null>;
  abstract save(draft: WriteRequest): Promise<void>;
  abstract remove(target: WorkTarget, requestId: string): Promise<void>;
}
export function workTarget(a: Assignment, g: Group, m: Membership): WorkTarget {
  return {
    group: g.id,
    assignment: a.id,
    revision: a.revision ?? 0,
    student: m.id,
    joinedAt: m.joinedAt ?? 0,
    teacher: g.teacher,
    teacherEpoch: g.teacherEpoch ?? 0,
  };
}
export function currentScore(a: Assignment, m: Membership, score?: Summary): Summary | undefined {
  if (!a.written || !score) return score;
  if (score.written && score.written.joinedAt !== (m.joinedAt ?? 0)) return undefined;
  return score;
}
