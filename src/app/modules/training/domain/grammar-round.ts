import {
  grammarSteps,
  type GrammarItem,
  type GrammarLesson,
  type GrammarStep,
} from '../../books/domain/grammar';
import { shuffle } from './quiz';

export type GrammarKind = 'all' | 'words' | 'letters' | 'single' | 'double';

function kindOf(item: GrammarItem): GrammarKind {
  if (item.letters) return 'letters';
  if (!item.extra) return 'words';
  return item.line.split('[').length === 2 ? 'single' : 'double';
}

export function grammarCatalog(lessons: GrammarLesson[]) {
  return lessons.map((lesson) => {
    const topics = lesson.units.map((unit) => {
      const key = lesson.lesson + '/' + unit.id;
      const tasks = grammarSteps(lesson, [unit]).map((step) => ({
        key: key + '/' + step.item.id,
        kind: kindOf(step.item),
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
