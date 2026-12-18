import type { Assignment } from '../../../core/domain/cloud';

export type Direction = 'k' | 'r' | 'both';
export type Grade = 1 | 2 | 3 | 4;
export type Rating = {
  id: string;
  key: string;
  at: number;
  type: 'review';
  grade: number;
  retention?: number;
  assignment?: string;
};
export type Change =
  | Rating
  | { id: string; key: string; at: number; type: 'undo' }
  | { id: string; key: string; at: number; type: 'put'; value: string };
export interface Memory {
  due: number;
  reps: number;
  state: unknown;
}
export abstract class StudyScheduler {
  abstract readonly ready: Promise<void>;
  abstract next(
    key: string,
    previous: Memory | undefined,
    at: number,
    grade: number,
    retention?: number,
  ): Memory;
}
export interface StudyState {
  cards: Record<string, Memory>;
  success: Set<string>;
  history: Rating[];
  fields: Record<string, string>;
}
export function project(changes: Change[], scheduler: StudyScheduler): StudyState {
  const ordered = [...new Map(changes.map((e) => [e.id, e])).values()].sort(
    (a, b) => a.at - b.at || (a.id < b.id ? -1 : 1),
  );
  const removed = new Set(ordered.filter((e) => e.type === 'undo').map((e) => e.key));
  const cards: StudyState['cards'] = Object.create(null),
    success = new Set<string>(),
    history: Rating[] = [],
    fields: StudyState['fields'] = Object.create(null);
  for (const e of ordered) {
    if (e.type === 'put') {
      fields[e.key] = e.value;
      continue;
    }
    if (e.type !== 'review' || removed.has(e.id)) continue;
    cards[e.key] = scheduler.next(e.key, cards[e.key], e.at, e.grade, e.retention);
    history.push(e);
    if (e.grade >= 3) {
      success.add(e.key);
      if (e.assignment) success.add(e.assignment + ':' + e.key);
    }
  }
  return { cards, success, history, fields };
}
export function credited(s: StudyState, id: string, d: Direction) {
  return (d === 'r' || s.success.has(id + ':k')) && (d === 'k' || s.success.has(id + ':r'));
}
export function creditedIn(s: StudyState, scope: string, id: string, d: Direction) {
  const has = (side: string) => {
    const key = scope + ':' + id + ':' + side;
    return s.success.has(key) || s.fields['quiz:' + key] === '1';
  };
  return (d === 'r' || has('k')) && (d === 'k' || has('r'));
}
type AssignmentWords = Pick<Assignment, 'group' | 'id' | 'words' | 'direction'>;

export function assignmentCredit(
  s: StudyState,
  a: AssignmentWords,
  id: string,
  d = a.direction,
): boolean {
  if (d === 'both') return assignmentCredit(s, a, id, 'k') && assignmentCredit(s, a, id, 'r');
  return (a.group === 'local' && credited(s, id, d)) || creditedIn(s, a.group + ':' + a.id, id, d);
}

// Сроки личных повторений и дневной лимит не ограничивают зачёт задания.
export function assignmentQueue(s: StudyState, a: AssignmentWords) {
  const sides: Direction[] = a.direction === 'both' ? ['k', 'r'] : [a.direction];
  return sides.flatMap((side) =>
    a.words.filter((id) => !assignmentCredit(s, a, id, side)).map((id) => id + ':' + side),
  );
}
export function buildQueue(
  ids: string[],
  s: StudyState,
  now: number,
  limit: number,
  d: Direction,
  free: boolean,
) {
  const sides = d === 'both' ? ['k', 'r'] : [d];
  const keys = (words: string[]) => sides.flatMap((side) => words.map((id) => id + ':' + side));
  if (free) return keys(ids);
  const due = keys(ids)
    .filter((k) => s.cards[k]?.due <= now)
    .sort((a, b) => s.cards[a].due - s.cards[b].due);
  const today = new Date(now).setHours(0, 0, 0, 0);
  const old = new Set<string>(),
    introduced = new Set<string>();
  for (const e of s.history) {
    const word = e.key.slice(0, -2);
    if (e.at < today) old.add(word);
    else if (!old.has(word)) introduced.add(word);
  }
  const fresh = ids
    .filter((id) => !old.has(id) && !introduced.has(id))
    .slice(0, Math.max(0, limit - introduced.size));
  const queue = [
    ...due,
    ...keys([...ids.filter((id) => old.has(id) || introduced.has(id)), ...fresh]).filter(
      (k) => !s.cards[k],
    ),
  ];
  for (let i = 1; i < queue.length - 1; i++) {
    const id = queue[i - 1].slice(0, -2);
    if (queue[i].slice(0, -2) === id) {
      const j = queue.findIndex((k, n) => n > i && k.slice(0, -2) !== id);
      if (j > 0) [queue[j], queue[i]] = [queue[i], queue[j]];
    }
  }
  return queue;
}
export abstract class Journal {
  abstract list(owner: string): Promise<Change[]>;
  abstract merge(
    owner: string,
    changes: Change[],
    scheduler: StudyScheduler,
    local: boolean,
  ): Promise<StudyState>;
  abstract pending(owner: string): Promise<Change[]>;
  abstract ack(owner: string, ids: string[]): Promise<void>;
}
function validField(key: string, value: string) {
  if (key === 'position')
    return /^-?\d+$/.test(value) && Number(value) >= 0 && Number(value) <= 328;
  if (key === 'retention') return [0.85, 0.9, 0.95].includes(Number(value));
  if (key === 'limit')
    return Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 50;
  if (!value || !/^(custom|note|plan):/.test(key)) return true;
  try {
    const item = JSON.parse(value);
    const nonempty = (v: unknown) => typeof v === 'string' && !!v.trim();
    if (key.startsWith('plan:'))
      return (
        item.id === key.slice(5) &&
        nonempty(item.title) &&
        typeof item.deadline === 'string' &&
        ['k', 'r', 'both'].includes(item.direction) &&
        Array.isArray(item.words) &&
        item.words.every(nonempty) &&
        Array.isArray(item.tasks) &&
        item.tasks.every(nonempty)
      );
    if (!Number.isInteger(item.page) || item.page < 0 || item.page > 328) return false;
    return key.startsWith('note:')
      ? nonempty(item.text)
      : item.id === key.slice(7) && item.lesson === 0 && nonempty(item.word) && nonempty(item.ru);
  } catch {
    return false;
  }
}
export function parseBackup(text: string): Change[] {
  const obj = JSON.parse(text);
  if (
    obj?.format !== 'khalmg.v1' ||
    !Array.isArray(obj.changes) ||
    obj.changes.some(
      (e: Change) =>
        !e ||
        typeof e.id !== 'string' ||
        !/^[-a-zA-Z0-9]{1,100}$/.test(e.id) ||
        !Number.isSafeInteger(e.at) ||
        e.at < 0 ||
        e.at > 8640000000000000 ||
        typeof e.key !== 'string' ||
        !(
          (e.type === 'review' &&
            [1, 2, 3, 4].includes(e.grade) &&
            (e.assignment === undefined ||
              (typeof e.assignment === 'string' && /^[\w-]+:[\w-]+$/.test(e.assignment))) &&
            (e.retention === undefined || [0.85, 0.9, 0.95].includes(e.retention)) &&
            /^[\w-]+:[kr]$/.test(e.key)) ||
          e.type === 'undo' ||
          (e.type === 'put' && typeof e.value === 'string' && validField(e.key, e.value))
        ),
    )
  )
    throw Error('Неверный формат резервной копии');
  return obj.changes;
}
