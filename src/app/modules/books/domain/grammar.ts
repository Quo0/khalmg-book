import { shuffle } from '../../training/domain/quiz';

export interface GrammarLesson {
  lesson: number;
  units: GrammarUnit[];
}

export interface GrammarUnit {
  id: string;
  title: string;
  focus: string;
  rule: number;
  items: GrammarItem[];
}

export interface GrammarItem {
  id: string;
  prompt: string;
  cue?: string;
  line: string;
  letters?: boolean;
  extra?: string[];
  why: string;
  page: number;
  exercise?: string;
  adapted?: boolean;
}

export interface GrammarStep {
  lesson: number;
  unit: GrammarUnit;
  item: GrammarItem;
}

export function grammarSteps(lesson: GrammarLesson, units = lesson.units): GrammarStep[] {
  return units.flatMap((unit) => unit.items.map((item) => ({ lesson: lesson.lesson, unit, item })));
}

export type GrammarKind = 'words' | 'letters' | 'completeWord' | 'completeSentence';

function kindOf(item: GrammarItem, words: { literal: string; slot: number }[][]): GrammarKind {
  if (item.letters) return 'letters';
  if (!item.extra) return 'words';
  // Если скрыто хотя бы одно целое слово, дополняем предложение.
  // Знаки препинания рядом с пропуском не считаются частью основы.
  const wholeWord = words.some(
    (word) =>
      word.some((part) => part.slot >= 0) && !word.some((part) => /\p{L}/u.test(part.literal)),
  );
  return wholeWord ? 'completeSentence' : 'completeWord';
}

// Квадратные скобки задают пропуски. Пробелы, знаки препинания и части
// основы остаются на месте, в том числе в заданиях на сборку по буквам.
export function parseLine(item: GrammarItem) {
  const answers: string[] = [];
  const words = item.line.split(' ').map((word) =>
    word
      .split(/(\[[^\]]+\])/u)
      .filter(Boolean)
      .flatMap((part) => {
        if (!part.startsWith('[')) return [{ literal: part, slot: -1 }];
        const text = part.slice(1, -1);
        return (item.letters ? Array.from(text) : [text]).map((token) => ({
          literal: '',
          slot: answers.push(token) - 1,
        }));
      }),
  );
  return { answers, words, kind: kindOf(item, words), solution: item.line.replace(/[\[\]]/gu, '') };
}

export function prepareQuestion(item: GrammarItem) {
  const parsed = parseLine(item);
  const bank = shuffle([...parsed.answers, ...(item.extra ?? [])]);
  if (!item.extra && bank.length > 2 && parsed.answers.every((token, i) => token === bank[i]))
    bank.push(bank.shift()!);
  return { ...parsed, bank };
}

export type Question = ReturnType<typeof prepareQuestion>;
export interface Attempt {
  // Индексы различают две одинаковые буквы в банке.
  slots: (number | null)[];
  active: number;
}

export function emptyAttempt(question: Question): Attempt {
  return { slots: question.answers.map(() => null), active: 0 };
}

export function insertToken(question: Question, attempt: Attempt, index: number): Attempt {
  const { active, slots } = attempt;
  if (!question.bank[index] || slots[active] !== null || slots.includes(index)) return attempt;
  const next = slots.slice();
  next[active] = index;
  const after = next.indexOf(null, active + 1);
  return { slots: next, active: after === -1 ? next.indexOf(null) : after };
}

export function editSlot(attempt: Attempt, i: number): Attempt {
  if (attempt.slots[i] === undefined) return attempt;
  const slots = attempt.slots.slice();
  slots[i] = null;
  return { slots, active: i };
}

export function evaluate(question: Question, attempt: Attempt) {
  if (attempt.slots.includes(null)) return;
  const matches = question.answers.map((text, i) => text === question.bank[attempt.slots[i]!]);
  return { matches, correct: matches.every(Boolean) };
}
