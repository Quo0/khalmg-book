import { CardReview, reviewSection } from '../../../core/domain/card-reviews';
import { Entry } from '../../books/domain/book';
import { Question } from '../../training/domain/quiz';
import { Direction } from '../../training/domain/study';

type Issue = Pick<CardReview, 'kind' | 'status'> & { card: { id: string } };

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

export function previewCredit(keys: Set<string>, id: string, direction: Direction) {
  return direction === 'both'
    ? keys.has(id + ':k') && keys.has(id + ':r')
    : keys.has(id + ':' + direction);
}
