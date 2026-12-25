import { grammarSteps, type GrammarLesson, type GrammarStep } from '../../books/domain/grammar';
import { shuffle } from './quiz';

export function grammarTopics(lessons: GrammarLesson[], excluded: ReadonlySet<string>) {
  return lessons.map((lesson) => ({
    lesson: lesson.lesson,
    topics: lesson.units.map((unit) => {
      const key = lesson.lesson + '/' + unit.id;
      return { key, unit, checked: !excluded.has(key), steps: grammarSteps(lesson, [unit]) };
    }),
  }));
}

export function grammarRound(steps: GrammarStep[], count: number, mixed: boolean) {
  const pool = mixed ? shuffle(steps) : steps;
  return pool.slice(0, count);
}
