import { CardReview, reviewSection } from '../../../core/domain/card-reviews';
import { catalog, Entry } from '../../books/domain/book';
import { Question } from '../../training/domain/quiz';
import { showListeningFormat } from '../../training/domain/round';
import { Direction } from '../../training/domain/study';
import type { WordAudio } from '../../../core/domain/cloud';
import type { Attempt, GrammarStep, Question as GrammarQuestion } from '../../books/domain/grammar';

export function listeningCategory(takes: Pick<WordAudio, 'id' | 'source'>[], lastId?: string) {
  const last = takes.find((take) => take.id === lastId) ?? takes[0];
  return last && last.source !== 'book' ? 'Произношение в группе' : 'Произношение';
}

type Issue = Pick<CardReview, 'kind' | 'status'> & { card: { id: string } };
const byId = new Map(catalog.map((w) => [w.id, w]));
export function reviewWords(ids: string[]) {
  const words: Entry[] = [];
  const missing: string[] = [];
  for (const id of ids) {
    const word = byId.get(id);
    if (word) words.push(word);
    else missing.push(id);
  }
  return { words, missing };
}

export function previewFormats(
  direction: Direction,
  lesson: boolean,
): (Direction | 'quiz' | 'audio' | 'pairs')[] {
  const sides: Direction[] = lesson ? ['k', 'r', 'both'] : [direction];
  const listening = showListeningFormat && (lesson || direction === 'k');
  return [...sides, 'quiz', 'pairs', ...(listening ? ['audio' as const] : [])];
}

export function reviewProgress(words: Entry[], checked: Set<string>, tickets: Issue[]) {
  const ids = new Set(words.map((w) => w.id));
  const problems = new Map<string, number>();
  let issues = 0;
  let fixed = 0;
  for (const t of tickets) {
    if (t.kind !== 'remark' || !ids.has(t.card.id)) continue;
    if (t.status === 'fixed') fixed++;
    if (reviewSection(t.status) === 'open') {
      problems.set(t.card.id, (problems.get(t.card.id) ?? 0) + 1);
      issues++;
    }
  }
  const rows = words.map((word, index) => ({
    word,
    number: index + 1,
    count: problems.get(word.id) ?? 0,
    state: problems.has(word.id) ? 'issue' : checked.has(word.id) ? 'ok' : 'fresh',
  }));
  return { rows, issues, fixed, reviewed: rows.filter((r) => r.state !== 'fresh').length };
}

export function quizContext(q: Question, selected: Entry | null) {
  const forward = q.side === 'k';
  const number = (entry: Entry) => q.options.findIndex((o) => o.id === entry.id) + 1;
  return [
    forward ? 'Выберите перевод' : 'Выберите слово на калмыцком',
    forward ? q.target.word : q.target.ru,
    ...q.options.map((w, i) => i + 1 + '. ' + (forward ? w.ru : w.word)),
    'Правильный ответ по ключу · ' + number(q.target),
    ...(selected ? ['Выбрано · ' + number(selected)] : []),
  ].join('\n');
}

export function pairsContext(words: Entry[]) {
  return ['Пары', ...words.map((w) => w.word + ' — ' + w.ru)].join('\n');
}

export function grammarContext(
  { lesson, unit, item }: GrammarStep,
  instruction: string,
  question: GrammarQuestion,
  attempt: Attempt,
) {
  const line = (slots?: Attempt['slots']) =>
    question.words
      .map((word) =>
        word
          .map(({ literal, slot }) => {
            if (slot < 0) return literal;
            const index = slots?.[slot];
            return index == null ? '…' : question.bank[index];
          })
          .join(''),
      )
      .join(' ');
  return [
    `Грамматика · Урок ${lesson} · ${unit.title}`,
    instruction + ' · ' + item.prompt,
    item.cue,
    line(),
    'Варианты · ' + question.bank.join(' · '),
    attempt.slots.some((i) => i !== null) && 'Пробный ответ · ' + line(attempt.slots),
    'Ответ по ключу · ' + question.solution,
    item.why,
    `Правило · стр. ${unit.rule} · ${item.adapted ? 'По образцу' : 'Пример'} · стр. ${item.page}` +
      (item.exercise ? ', упр. ' + item.exercise : ''),
    `Код задания · ${lesson}/${unit.id}/${item.id}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function previewCredit(keys: Set<string>, id: string, direction: Direction) {
  return direction === 'both'
    ? keys.has(id + ':k') && keys.has(id + ':r')
    : keys.has(id + ':' + direction);
}
