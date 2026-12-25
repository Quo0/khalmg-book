import type { QuizTarget } from './quiz';
import { shuffle } from './quiz';

// Единый переключатель для тренировки и режима «Глазами ученика».
export const showListeningFormat = false;

// Limit distinct words, keeping the queue's direction order and due dates intact.
export function roundKeys(keys: string[], targets: QuizTarget[], count: number, random: boolean) {
  if (count >= targets.length) return keys;
  const words = random ? shuffle(targets) : targets;
  const selected = new Set(words.slice(0, count).map((t) => t.word.id));
  return keys.filter((key) => selected.has(key.slice(0, -2)));
}
