import { inArchive } from './journal';
import type { Assignment, Group, Question, TaskSection } from './cloud';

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
export function requiresSubmission(a: Assignment, i: number): boolean {
  return !!a.written?.taskIds.includes(a.taskIds?.[i] ?? String(i));
}
export interface EditableSection extends TaskSection {
  blocks: (Question & { text: string })[];
}
export const questionLabels = {
  check: 'Отметить галочкой',
  written: 'Письменный ответ',
  audio: 'Аудиоответ',
};
// Text and progress still use the original flat order. Old assignments form one implicit task.
export function sectionsOf(a: Assignment) {
  const sections: TaskSection[] =
    a.sections ??
    (a.tasks.length
      ? [
          {
            id: 'legacy',
            title: a.written?.instruction ?? 'Выполните по порядку',
            blocks: a.tasks.map((_, i) => ({
              id: a.taskIds?.[i] ?? String(i),
              kind: requiresSubmission(a, i) ? 'written' : 'check',
            })),
          },
        ]
      : []);
  let index = 0;
  return sections.map((s) => ({
    ...s,
    blocks: s.blocks.map((b) => ({ ...b, text: a.tasks[index], index: index++ })),
  }));
}
export function questionContent(
  sections: EditableSection[],
): Pick<Assignment, 'tasks' | 'taskIds' | 'written' | 'sections'> {
  const blocks = sections.flatMap((s) => s.blocks);
  const taskIds = blocks.filter((b) => b.kind !== 'check').map((b) => b.id);
  return {
    tasks: blocks.map((b) => b.text.trim()),
    taskIds: blocks.map((b) => b.id),
    ...(sections.length && {
      sections: sections.map((s) => ({
        id: s.id,
        title: s.title.trim(),
        blocks: s.blocks.map(({ id, kind }) => ({ id, kind })),
      })),
    }),
    ...(taskIds.length && { written: { instruction: '', taskIds } }),
  };
}
export function sectionShape(a: Assignment) {
  return JSON.stringify(a.sections?.map((s) => [s.title, s.blocks.map((b) => b.kind)]));
}
export function sectionError(a: Assignment) {
  if (!a.sections) return '';
  const blocks = a.sections.flatMap((s) => s.blocks);
  for (const [i, section] of a.sections.entries()) {
    const name = 'Задача ' + (i + 1);
    if (!section.title.trim()) return name + ' — введите заголовок.';
    if (section.title.length > 4000) return name + ' — сократите заголовок до 4000 символов.';
    if (!section.blocks.length) return name + ' — добавьте вопрос или удалите пустую задачу.';
    const missing = section.blocks.findIndex(
      (b) => !a.tasks[a.taskIds?.indexOf(b.id) ?? -1]?.trim(),
    );
    if (missing !== -1) return name + ' — заполните вопрос ' + (missing + 1) + '.';
  }
  if (a.tasks.some((t) => t.length > 4000)) return 'Сократите каждый вопрос до 4000 символов.';
  if (blocks.length > 60) return 'Оставьте не больше 60 вопросов в задании.';
  if (blocks.filter((b) => b.kind === 'audio').length > 8)
    return 'Оставьте не больше 8 аудиоответов в задании.';
  const ids = blocks.filter((b) => b.kind !== 'check').map((b) => b.id);
  if (ids.length > 40) return 'Оставьте не больше 40 вопросов с письменным или аудиоответом.';
  if (
    !blocks.length ||
    blocks.length !== a.tasks.length ||
    new Set(a.taskIds).size !== blocks.length ||
    new Set(a.sections.map((s) => s.id)).size !== a.sections.length ||
    blocks.some((b, i) => b.id !== a.taskIds?.[i] || !Object.hasOwn(questionLabels, b.kind)) ||
    JSON.stringify(ids) !== JSON.stringify(a.written?.taskIds ?? [])
  )
    return 'Проверьте состав задач.';
  return '';
}
function responseContexts(a: Assignment) {
  return new Map(
    sectionsOf(a).flatMap((s) =>
      s.blocks
        .filter((b) => b.kind !== 'check')
        .map((b) => [b.id, JSON.stringify([s.id, s.title, b.kind, b.text])] as const),
    ),
  );
}
export function writtenChanged(before: Assignment, after: Assignment): boolean {
  if (!before.written || !after.written) return !!before.written !== !!after.written;
  const left = responseContexts(before),
    right = responseContexts(after);
  return left.size !== right.size || [...left].some(([id, context]) => right.get(id) !== context);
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
    ...(a.sections && {
      sections: sectionsOf(a).map((s) => ({
        id: crypto.randomUUID(),
        title: s.title,
        blocks: s.blocks.map((b) => ({ id: taskIds[b.index], kind: b.kind })),
      })),
    }),
    ...(a.written && {
      written: {
        instruction: a.written.instruction.trim(),
        taskIds: taskIds.filter((_, i) => requiresSubmission(a, i)),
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
    !sectionError(a) &&
    (!a.written ||
      ((!!a.sections || !!a.written.instruction.trim()) &&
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
  if (writtenChanged(before, after)) changes.push('Изменены вопросы с ответами');
  else if (sectionShape(before) !== sectionShape(after)) changes.push('Изменены задачи');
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
