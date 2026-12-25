import { lessonNumbers } from '../../../core/domain/assignments';
import type { groupPlans } from '../../../core/domain/journal';
import {
  grammarSteps,
  parseLine,
  type GrammarLesson,
  type GrammarStep,
} from '../../books/domain/grammar';
import { shuffle } from './quiz';

export function assignedGrammarLessons(plans: ReturnType<typeof groupPlans>) {
  const ids = new Set<number>();
  for (const { group, current } of plans) {
    if (group.archivedAt) continue;
    for (const { a } of current) {
      for (const lesson of lessonNumbers(a)) ids.add(lesson);
    }
  }
  return ids;
}

export function grammarCatalog(lessons: GrammarLesson[]) {
  return lessons.map((lesson) => {
    const topics = lesson.units.map((unit) => {
      const key = lesson.lesson + '/' + unit.id;
      const tasks = grammarSteps(lesson, [unit]).map((step) => ({
        key: key + '/' + step.item.id,
        kind: parseLine(step.item).kind,
        step,
      }));
      return { key, title: unit.title, tasks };
    });
    return {
      lesson: lesson.lesson,
      key: String(lesson.lesson),
      topics,
      tasks: topics.flatMap((t) => t.tasks),
    };
  });
}

export type GrammarBranch = ReturnType<typeof grammarCatalog>[number];
export type GrammarTask = GrammarBranch['tasks'][number];

export function grammarSelection(tasks: GrammarTask[], selected: ReadonlySet<string>) {
  const count = tasks.filter((t) => selected.has(t.key)).length;
  return {
    count,
    checked: count > 0 && count === tasks.length,
    partial: count > 0 && count < tasks.length,
  };
}

export function markTasks(previous: ReadonlySet<string>, tasks: GrammarTask[], checked: boolean) {
  const next = new Set(previous);
  for (const task of tasks) {
    if (checked) next.add(task.key);
    else next.delete(task.key);
  }
  return next;
}

export function grammarRound(steps: GrammarStep[], count: number, mixed: boolean) {
  const pool = mixed ? shuffle(steps) : steps;
  return pool.slice(0, count);
}
