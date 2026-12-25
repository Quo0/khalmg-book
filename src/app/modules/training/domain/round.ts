import type { QuizTarget } from './quiz';
import { shuffle } from './quiz';

// Единый переключатель для тренировки и режима «Глазами ученика».
export const showListeningFormat = false;

export function roundKeys(keys: string[], targets: QuizTarget[], count: number) {
  if (count >= targets.length) return keys;
  const selected = new Set(targets.slice(0, count).map((t) => t.word.id));
  return keys.filter((key) => selected.has(key.slice(0, -2)));
}

export function shuffledKeys(targets: QuizTarget[], count: number) {
  const words = shuffle(targets).slice(0, count);
  const reverse = words.filter((t) => t.sides.length > 1);
  // Не ставим рядом две стороны одного слова на границе проходов.
  if (words.length > 1 && words.at(-1) === reverse[0]) words.unshift(words.pop()!);
  return [
    ...words.map(({ word, sides }) => word.id + ':' + sides[0]),
    ...reverse.map(({ word, sides }) => word.id + ':' + sides[1]),
  ];
}
