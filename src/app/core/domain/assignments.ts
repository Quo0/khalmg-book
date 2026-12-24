import { inArchive } from './journal';
import type { Assignment, Group } from './cloud';

export function lessonNumbers(a: Assignment) {
  return a.lessons?.length ? a.lessons : [a.lesson];
}
export function lessonLabel(a: Assignment) {
  const ids = lessonNumbers(a);
  return (ids.length > 1 ? 'Уроки ' : 'Урок ') + ids.join(', ');
}
export function toggleLesson(selected: string[], ids: string[]) {
  const picked = new Set(selected);
  const all = ids.every((id) => picked.has(id));
  for (const id of ids)
    if (all) picked.delete(id);
    else picked.add(id);
  return [...picked];
}

function materialsFor(a: Assignment, group: string) {
  return group === a.group ? [...(a.materialIds ?? [])] : [];
}
export function previewAssignment(a: Assignment, group: string): Assignment {
  return { ...a, group, materialIds: materialsFor(a, group) };
}

export function splitPrompts(text: string): string[] {
  return text
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}
export function isWritten(a: Assignment, i: number): boolean {
  return !!a.written?.taskIds.includes(a.taskIds?.[i] ?? String(i));
}
export function writtenChanged(before: Assignment, after: Assignment): boolean {
  if (!before.written || !after.written) return !!before.written !== !!after.written;
  return (
    before.written.instruction !== after.written.instruction ||
    before.written.taskIds.length !== after.written.taskIds.length ||
    before.written.taskIds.some(
      (id) =>
        !after.written!.taskIds.includes(id) ||
        before.tasks[before.taskIds!.indexOf(id)] !== after.tasks[after.taskIds!.indexOf(id)],
    )
  );
}

// Whitelist content. The new group must never inherit history or another group's file references.
export function issue(a: Assignment, group: string, deadline: string): Assignment {
  const taskIds = a.tasks.map(() => crypto.randomUUID());
  return {
    id: crypto.randomUUID(),
    group,
    deadline,
    title: a.title.trim(),
    lesson: a.lesson,
    lessons: [...lessonNumbers(a)],
    direction: a.direction,
    words: [...a.words],
    tasks: [...a.tasks],
    taskIds,
    ...(a.written && {
      written: {
        instruction: a.written.instruction.trim(),
        taskIds: taskIds.filter((_, i) => isWritten(a, i)),
      },
    }),
    materialIds: materialsFor(a, group),
    createdAt: Date.now(),
  };
}
export function ready(a: Assignment) {
  return (
    !!a.title.trim() &&
    !!(a.words.length || a.tasks.length) &&
    (!a.written ||
      (!!a.written.instruction.trim() &&
        a.written.instruction.length <= 4000 &&
        a.written.taskIds.length > 0 &&
        a.written.taskIds.length <= 40 &&
        a.written.taskIds.every((id) => {
          const text = a.tasks[a.taskIds?.indexOf(id) ?? -1];
          return text?.trim() && text.length <= 4000;
        })))
  );
}
export function editSummary(before: Assignment, after: Assignment, now: number, started: boolean) {
  const changes: string[] = [];
  const difference = (label: string, left: string[], right: string[]) => {
    const added = right.filter((id) => !left.includes(id)).length;
    const removed = left.filter((id) => !right.includes(id)).length;
    if (added || removed)
      changes.push(
        label +
          ' ' +
          [added ? '+' + added : '', removed ? '−' + removed : ''].filter(Boolean).join(' '),
      );
  };
  difference('Слова', before.words, after.words);
  difference('Материалы', before.materialIds ?? [], after.materialIds ?? []);
  const keys = (a: Assignment) => a.tasks.map((_, i) => a.taskIds?.[i] ?? String(i));
  const prev = keys(before),
    next = keys(after);
  difference('Упражнения', prev, next);
  if (writtenChanged(before, after)) changes.push('Изменена письменная часть');
  if (before.deadline !== after.deadline)
    changes.push('Новый срок — ' + after.deadline.split('-').reverse().join('.'));
  if (after.direction !== before.direction) changes.push('Изменено направление тренировки');
  if (lessonLabel(before) !== lessonLabel(after)) changes.push('Изменены уроки');
  const notify =
    !!changes.length && (started || !before.createdAt || now - before.createdAt >= 600000);
  if (after.title.trim() !== before.title.trim()) changes.push('Изменено название');
  if (prev.join() === next.join() && JSON.stringify(before.tasks) !== JSON.stringify(after.tasks))
    changes.push('Уточнены упражнения');
  else if (
    prev.length === next.length &&
    prev.every((id) => next.includes(id)) &&
    prev.join() !== next.join()
  )
    changes.push('Изменён порядок упражнений');
  return { changes, notify };
}

export function notifications(
  groups: Group[],
  work: Assignment[],
  user: string,
  fields: Record<string, string>,
  now: number,
) {
  const active = new Map(groups.filter((g) => !g.archivedAt).map((g) => [g.id, g]));
  return work
    .flatMap((a) => {
      const g = active.get(a.group);
      const member = g?.members.find((m) => m.id === user);
      const n = a.notice;
      if (!g || !member || !n || n.at < (member.joinedAt ?? 0) || inArchive(a, now)) return [];
      const key = 'notice:' + g.id + ':' + a.id + ':' + n.id;
      return [{ a, group: g.title, notice: n, key, unread: fields[key] !== '1' }];
    })
    .sort((a, b) => Number(b.unread) - Number(a.unread) || b.notice.at - a.notice.at);
}
