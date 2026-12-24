import {
  type Assignment,
  type Classroom,
  type Group,
  type Membership,
  type Summary,
  emptyClass,
} from './cloud';
import type { QuestionThread } from './questions';
import { currentScore } from './written-work';

export function workStatus(a: Assignment, score: Summary | undefined, now: number) {
  if (!a.words.length && !a.tasks.length) return 'Без содержимого';
  if (score?.pending) return 'Ждём синхронизацию';
  if (score && score.count === a.words.length && score.tasks.length === a.tasks.length)
    return 'Выполнено';
  if (now > new Date(a.deadline + 'T23:59:59.999').getTime()) return 'Просрочено';
  return score?.count || score?.tasks.length ? 'В процессе' : 'Не начато';
}

export function inArchive(a: Assignment, now: number) {
  if (a.group === 'local') return false;
  if (a.archivedAt || (!a.tasks.length && !a.words.length)) return true;
  const cutoff = new Date(now);
  const today = cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - 7);
  return localDay(a.deadline) < cutoff.getTime() || !!(a.completedAt && a.completedAt < today);
}
export function studentPlan(work: Assignment[], progress: (a: Assignment) => Summary, now: number) {
  const all = work.map((a) => {
    const score = progress(a);
    return { a, score, status: workStatus(a, score, now) };
  });
  all.sort((left, right) => left.a.deadline.localeCompare(right.a.deadline));
  const rows = all.filter((row) => !inArchive(row.a, now));
  const archive = all
    .filter((row) => inArchive(row.a, now) && row.status !== 'Без содержимого')
    .reverse();
  const current = rows.filter((row) => row.status === 'Не начато' || row.status === 'В процессе');
  const overdue = rows.filter((row) => row.status === 'Просрочено').reverse();
  const completed = rows.filter((row) => row.status === 'Выполнено').reverse();
  return {
    current,
    archive,
    overdue,
    completed,
    done: !current.length && !overdue.length && !!completed.length,
  };
}

export type StudentPlan = ReturnType<typeof studentPlan>;

export function groupPlans(
  groups: Group[],
  work: Assignment[],
  progress: (a: Assignment) => Summary,
  now: number,
) {
  const byGroup = new Map<string, Assignment[]>(groups.map((group) => [group.id, []]));
  for (const a of work) byGroup.get(a.group)?.push(a);
  return groups
    .map((group) => ({ group, ...studentPlan(byGroup.get(group.id)!, progress, now) }))
    .sort((a, b) => {
      const left = a.current[0],
        right = b.current[0];
      if (!left && !right) return Number(!!b.overdue.length) - Number(!!a.overdue.length);
      if (!left || !right) return Number(!!right) - Number(!!left);
      return left.a.deadline.localeCompare(right.a.deadline);
    });
}

export interface JournalResult {
  a: Assignment;
  member: Membership;
  score?: Summary;
  status: ReturnType<typeof workStatus>;
}

function localDay(iso: string) {
  return new Date(iso + 'T00:00:00').getTime();
}

export function groupJournal(group: Group, data: Classroom, now: number) {
  const today = new Date(now).setHours(0, 0, 0, 0);
  const scores = new Map<string, Map<string, Summary>>();
  for (const score of data.scores) {
    if (score.group !== group.id) continue;
    if (!scores.has(score.assignment)) scores.set(score.assignment, new Map());
    scores.get(score.assignment)!.set(score.student, score);
  }
  const rows = group.members.map((member) => ({ member, results: [] as JournalResult[], done: 0 }));
  const columns = data.work
    .filter((a) => a.group === group.id)
    .sort((a, b) => a.deadline.localeCompare(b.deadline) || a.title.localeCompare(b.title, 'ru'))
    .map((a) => {
      let done = 0;
      const results = rows.map((row) => {
        const score = currentScore(a, row.member, scores.get(a.id)?.get(row.member.id));
        const result: JournalResult = {
          a,
          member: row.member,
          score,
          status: workStatus(a, score, now),
        };
        if (result.status === 'Выполнено') {
          done++;
          row.done++;
        }
        row.results.push(result);
        return result;
      });
      const deadline = localDay(a.deadline);
      const empty = !a.words.length && !a.tasks.length;
      return {
        a,
        results,
        done,
        empty,
        today: deadline === today,
        archived: inArchive(a, now),
      };
    });
  const current = columns.filter((c) => !c.archived);
  const late = new Set<string>();
  for (const column of current) {
    for (const result of column.results)
      if (result.status === 'Просрочено') late.add(result.member.id);
  }
  return {
    rows,
    late,
    total: columns.filter((c) => !c.empty).length,
    current,
    archive: columns.filter((c) => c.archived).reverse(),
  };
}

export function waitingForTeacher(q: QuestionThread) {
  return q.role === 'teacher' && !!q.target && q.last === 'student';
}

// Переключателю групп не нужны результаты учеников.
export function teacherGroups(groups: Group[], threads: QuestionThread[]) {
  const questions = new Map<string, number>();
  for (const thread of threads) {
    if (waitingForTeacher(thread))
      questions.set(thread.group, (questions.get(thread.group) ?? 0) + 1);
  }
  return groups
    .map((group) => ({ group, waiting: questions.get(group.id) ?? 0 }))
    .sort((a, b) => a.group.title.localeCompare(b.group.title, 'ru'));
}

export function teacherOverview(
  groups: Group[],
  data: Classroom,
  threads: QuestionThread[],
  now: number,
) {
  const students = new Set<string>();
  const late = new Set<string>();
  const today = new Date(now).setHours(0, 0, 0, 0);
  const byGroup = new Map(groups.filter((g) => !g.archivedAt).map((g) => [g.id, emptyClass()]));
  for (const a of data.work) byGroup.get(a.group)?.work.push(a);
  for (const s of data.scores) byGroup.get(s.group)?.scores.push(s);
  const rows = teacherGroups(groups, threads).map(({ group, waiting }) => {
    if (group.archivedAt) return { group, waiting, late: 0, next: undefined };
    for (const member of group.members) students.add(member.id);
    const journal = groupJournal(group, byGroup.get(group.id)!, now);
    for (const id of journal.late) late.add(id);
    const next = journal.current.find((c) => localDay(c.a.deadline) >= today);
    return {
      group,
      waiting,
      late: journal.late.size,
      next: next && { a: next.a, done: next.done },
    };
  });
  const active = rows.filter((r) => !r.group.archivedAt);
  const archived = rows
    .filter((r) => r.group.archivedAt)
    .sort((a, b) => b.group.archivedAt! - a.group.archivedAt!);
  return {
    active,
    archived,
    students: students.size,
    late: late.size,
    waiting: active.reduce((count, r) => count + r.waiting, 0),
  };
}
export type TeacherOverview = ReturnType<typeof teacherOverview>;
