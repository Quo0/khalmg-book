import type { Entry } from '../../books/domain/book';
import { aliases, shuffle } from './quiz';

type Column = (Entry | null)[];
export interface Board {
  k: Column;
  r: Column;
  waiting: Entry[];
}

function fill(board: Board): Board {
  const active = board.k.filter((w) => !!w);
  if (active.length > 2 || !board.waiting.length) return board;
  const seen = new Set(active.flatMap(aliases));
  const added: Entry[] = [],
    waiting: Entry[] = [];
  for (const word of board.waiting) {
    // Defer homonyms and shared translations until their competing pair leaves.
    if (active.length + added.length >= 5 || aliases(word).some((a) => seen.has(a))) {
      waiting.push(word);
    } else {
      added.push(word);
      for (const a of aliases(word)) seen.add(a);
    }
  }
  function insert(column: Column, words: Entry[]) {
    let i = 0;
    return column.map((w) => w ?? words[i++] ?? null);
  }
  const translations = shuffle(added);
  if (added.length > 1 && translations.every((w, i) => w === added[i]))
    translations.push(translations.shift()!);
  return { k: insert(board.k, added), r: insert(board.r, translations), waiting };
}

export function startPairs(words: Entry[], shuffleWords = true): Board {
  return fill({
    k: Array(5).fill(null),
    r: Array(5).fill(null),
    waiting: shuffleWords ? shuffle(words) : words,
  });
}

export function removePair(board: Board, id: string): Board {
  if (!board.k.some((w) => w?.id === id)) return board;
  const clear = (word: Entry | null) => (word?.id === id ? null : word);
  return fill({ k: board.k.map(clear), r: board.r.map(clear), waiting: board.waiting });
}
