import type { Assignment, Classroom, Group, Membership, Summary } from './cloud';

export function workStatus(a: Assignment, score: Summary | undefined, now: number) {
  if (!a.words.length && !a.tasks.length) return 'Без содержимого';
  if (score && score.count === a.words.length && score.tasks.length === a.tasks.length)
    return 'Выполнено';
  if (now > new Date(a.deadline + 'T23:59:59.999').getTime()) return 'Просрочено';
  return score?.count || score?.tasks.length ? 'В процессе' : 'Не начато';
}

export function studentPlan(work: Assignment[], progress: (a: Assignment) => Summary, now: number) {
  const rows = work.map((a) => {
    const score = progress(a);
    return { a, score, status: workStatus(a, score, now) };
  });
  rows.sort((left, right) => left.a.deadline.localeCompare(right.a.deadline));
  const current = rows.filter((row) => row.status === 'Не начато' || row.status === 'В процессе');
  const overdue = rows.filter((row) => row.status === 'Просрочено').reverse();
  const completed = rows.filter((row) => row.status === 'Выполнено').reverse();
  return {
    current,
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
  const cutoff = new Date(now);
  const today = cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - 7);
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
        const score = scores.get(a.id)?.get(row.member.id);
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
        archived: empty || deadline < cutoff.getTime(),
      };
    });
  return {
    rows,
    total: columns.filter((c) => !c.empty).length,
    current: columns.filter((c) => !c.archived),
    archive: columns.filter((c) => c.archived).reverse(),
  };
}
