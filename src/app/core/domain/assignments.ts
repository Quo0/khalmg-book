import type { Assignment } from './cloud';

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

// Whitelist content. The new group must never inherit history or another group's file references.
export function issue(a: Assignment, group: string, deadline: string): Assignment {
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
    taskIds: a.tasks.map(() => crypto.randomUUID()),
    materialIds: group === a.group ? [...(a.materialIds ?? [])] : [],
    createdAt: Date.now(),
  };
}
export function ready(a: Assignment) {
  return !!a.title.trim() && !!(a.words.length || a.tasks.length);
}
