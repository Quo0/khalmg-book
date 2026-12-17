import type { Group } from './cloud';

export type QuestionVisibility = 'private' | 'group';
export type QuestionRole = 'student' | 'teacher';
export interface QuestionTarget {
  group: string;
  teacher: string;
  teacherEpoch: number;
  joinedAt: number;
  visibility: QuestionVisibility;
}

export function targetFor(
  group: Group,
  owner: string,
  visibility: QuestionVisibility,
): QuestionTarget | undefined {
  const member = group.members.find((m) => m.id === owner);
  if (!member || group.teacher === owner) return undefined;
  return {
    group: group.id,
    teacher: group.teacher,
    teacherEpoch: group.teacherEpoch ?? 0,
    joinedAt: member.joinedAt ?? 0,
    visibility,
  };
}

export interface QuestionThread {
  id: string;
  group: string;
  title: string;
  teacherName: string;
  studentName?: string;
  page: number;
  visibility: QuestionVisibility;
  role: QuestionRole | 'reader' | 'archive';
  target?: QuestionTarget;
  preview: string;
  last: QuestionRole;
  updatedAt: number;
  unread: boolean;
  seq: number;
}

export interface QuestionMessage {
  role: QuestionRole;
  teacherName?: string;
  teacherEpoch?: number;
  text: string;
  at: number;
  seq: number;
}
export interface Discussion {
  thread: QuestionThread;
  messages: QuestionMessage[];
}

export interface OutgoingQuestion {
  id: string;
  owner: string;
  thread?: string;
  target: QuestionTarget;
  page: number;
  text: string;
}
export interface QueuedQuestion extends OutgoingQuestion {
  at: number;
  title: string;
  recipient: string;
  stopped?: boolean;
}

export abstract class QuestionsRepository {
  abstract list(): Promise<QuestionThread[]>;
  abstract open(id: string): Promise<Discussion>;
  abstract send(message: OutgoingQuestion): Promise<string>;
  abstract read(id: string, seq: number): Promise<void>;
  abstract hide(id: string): Promise<void>;
}

export abstract class QuestionOutbox {
  abstract list(owner: string): Promise<QueuedQuestion[]>;
  abstract add(item: QueuedQuestion): Promise<void>;
  abstract stop(owner: string, id: string): Promise<void>;
  abstract remove(owner: string, id: string): Promise<void>;
}
