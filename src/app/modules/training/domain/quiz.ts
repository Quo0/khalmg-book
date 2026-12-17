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

function shuffle<T>(values: readonly T[]) {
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
function aliases(w: Entry) {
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

export function buildRound(
  pool: Entry[],
  lesson: number,
  direction: Direction,
  limit: number,
  assigned?: string[],
) {
  const targets = shuffle(
    pool.filter((w) => w.lesson === lesson && (!assigned || assigned.includes(w.id))),
  );
  const questions: Question[] = [];
  const first = Math.random() < 0.5 ? 'k' : 'r';
  const other = first === 'k' ? 'r' : 'k';
  for (const target of targets) {
    if (questions.length >= limit) break;
    const side = direction === 'both' ? (questions.length % 2 === 0 ? first : other) : direction;
    const question = makeQuestion(target, side, pool);
    if (question) questions.push(question);
  }
  return questions;
}
