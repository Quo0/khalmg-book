import type { Entry } from '../../books/domain/book';
import type { Direction } from './study';

export type Side = Exclude<Direction, 'both'>;
export interface Question {
  target: Entry;
  side: Side;
  options: Entry[];
}

export function quizPool(entries: Entry[], lesson: number, previous: boolean) {
  return entries.filter(
    (w) => w.lesson === lesson || (previous && lesson > 1 && w.lesson === lesson - 1),
  );
}

export function shuffle<T>(values: readonly T[]) {
  const result = values.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Two distinct rows can have the same valid translation in either direction.
function terms(text: string) {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/\([^)]*\)/g, '')
    .split(/[,;/]/)
    .map((s) =>
      s
        .replace(/^\s*\d+\.\s*/, '')
        .trim()
        .replace(/[.!?]+$/, ''),
    )
    .filter(Boolean);
}
export function aliases(w: Entry) {
  return [...terms(w.word).map((t) => 'k:' + t), ...terms(w.ru).map((t) => 'r:' + t)];
}

export function makeQuestion(target: Entry, side: Side, pool: Entry[]): Question | undefined {
  const options = [target];
  const used = new Set(aliases(target));
  const available = shuffle(pool).filter((w) => w.id !== target.id);
  // Prefer plausible alternatives from the same part of speech.
  if (target.pos)
    available.sort((a, b) => Number(b.pos === target.pos) - Number(a.pos === target.pos));
  function add(lesson?: number) {
    const next = available.find(
      (w) =>
        (lesson === undefined || w.lesson === lesson) &&
        !options.some((o) => o.id === w.id) &&
        !aliases(w).some((a) => used.has(a)),
    );
    if (next) {
      options.push(next);
      for (const a of aliases(next)) used.add(a);
    }
  }
  add(target.lesson);
  if (target.lesson > 1 && pool.some((w) => w.lesson === target.lesson - 1)) add(target.lesson - 1);
  while (options.length < 4) {
    const before = options.length;
    add();
    if (options.length === before) return undefined;
  }
  return { target, side, options: shuffle(options) };
}

export interface QuizTarget {
  word: Entry;
  sides: Side[];
}
export interface QuizPlan {
  entries: Entry[];
  targets: QuizTarget[];
  limit: number;
  previous: boolean;
  double: boolean;
  shuffleWords?: boolean;
}

// One question per word, respecting independently scheduled directions.
export function quizTargets(entries: Entry[], keys: string[]): QuizTarget[] {
  const words = new Map(entries.map((w) => [w.id, w]));
  const targets = new Map<string, QuizTarget>();
  for (const key of keys) {
    const word = words.get(key.slice(0, -2));
    if (!word) continue;
    const target = targets.get(word.id) ?? { word, sides: [] as Side[] };
    target.sides.push(key.endsWith(':k') ? 'k' : 'r');
    targets.set(word.id, target);
  }
  return [...targets.values()];
}

export function optionsFor(plan: QuizPlan, word: Entry) {
  if (word.topic) return plan.entries.filter((w) => w.topic === word.topic);
  // Personal cards can use the first lesson as a source of distractors.
  return word.lesson
    ? quizPool(plan.entries, word.lesson, plan.previous)
    : plan.entries.filter((w) => !w.topic && (w.lesson === 0 || w.lesson === 1));
}

export function buildRound(plan: QuizPlan) {
  const questions: Question[] = [];
  const reverse: Question[] = [];
  let preferred: Side = Math.random() < 0.5 ? 'k' : 'r';
  const targets = plan.shuffleWords === false ? plan.targets : shuffle(plan.targets);
  for (const { word, sides } of targets) {
    if (questions.length >= plan.limit) break;
    const pool = optionsFor(plan, word);
    const side = sides.includes(preferred) ? preferred : sides[0];
    const question = makeQuestion(word, side, pool);
    if (!question) continue;
    questions.push(question);
    preferred = side === 'k' ? 'r' : 'k';
    if (plan.double && sides.includes(preferred)) {
      const other = makeQuestion(word, preferred, pool);
      if (other) reverse.push(other);
    }
  }
  return [...questions, ...reverse];
}
