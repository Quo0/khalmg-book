import type { Assignment, Group, Membership, Summary } from './cloud';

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
export interface WriteRequest extends WorkTarget {
  requestId: string;
  lines: WorkLine[];
}
export interface Submission extends WorkTarget {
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
