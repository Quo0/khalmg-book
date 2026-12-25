import { colors } from '../../books/domain/colors';
import { shuffle } from './quiz';

export type Color = (typeof colors)[number];

interface LotusQuestion {
  target: Color;
  options: Color[];
  hint: boolean;
  answer?: Color;
}

export interface LotusRound {
  question?: LotusQuestion;
  waiting: Color[];
  petals: Color[];
  review: Color[];
}

function draw(round: LotusRound, opening = false): LotusRound {
  const [target, ...waiting] = round.waiting;
  if (!target) return { ...round, question: undefined };
  const others = opening
    ? colors.filter((c) => ['color-green', 'color-blue', 'color-yellow'].includes(c.id))
    : shuffle(colors.filter((c) => c !== target)).slice(0, 3);
  const question = { target, options: shuffle([target, ...others]), hint: false };
  return { ...round, question, waiting };
}

export function startLotus(opening = false): LotusRound {
  const waiting = shuffle(colors);
  // Первое знакомство с игрой начинаем с «улан» и четырёх контрастных образцов.
  if (opening) {
    const red = waiting.findIndex((c) => c.id === 'color-red');
    [waiting[0], waiting[red]] = [waiting[red], waiting[0]];
  }
  return draw({ waiting, petals: [], review: [] }, opening);
}

export function hintLotus(round: LotusRound): LotusRound {
  const q = round.question;
  if (!q || q.answer || q.hint) return round;
  return { ...round, question: { ...q, hint: true } };
}

export function answerLotus(round: LotusRound, index: number): LotusRound {
  const q = round.question;
  if (!q || q.answer || !q.options[index]) return round;
  const question = { ...q, answer: q.options[index] };
  if (!q.hint && question.answer === q.target) {
    return { ...round, question, petals: [...round.petals, q.target] };
  }
  return {
    ...round,
    question,
    waiting: [...round.waiting, q.target],
    review: round.review.includes(q.target) ? round.review : [...round.review, q.target],
  };
}

export function nextLotus(round: LotusRound): LotusRound {
  return round.question?.answer ? draw(round) : round;
}

export function switchLotus(round: LotusRound): LotusRound {
  const q = round.question;
  if (!q || q.answer) return nextLotus(round);
  // Не раскрываем ответ сменой направления и не сбрасываем взятую подсказку.
  if (q.hint || !round.waiting.length) return round;
  return draw({ ...round, waiting: [...round.waiting, q.target] });
}
