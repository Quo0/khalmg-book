import { describe, expect, it } from 'vitest';
import { colors } from '../../books/domain/colors';
import {
  answerLotus,
  hintLotus,
  nextLotus,
  startLotus,
  switchLotus,
  type LotusRound,
} from './lotus';

function solve(round: LotusRound) {
  const { options, target } = round.question!;
  return answerLotus(round, options.indexOf(target));
}

describe('Цветной лотос', () => {
  it('даёт четыре разных варианта, по одному лепестку на слово и не учитывает двойное нажатие', () => {
    let game = startLotus(true);
    expect(game.question!.target.word).toBe('улан');
    for (let i = 0; i < colors.length; i++) {
      const q = game.question!;
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.target);
      expect(nextLotus(game)).toBe(game);
      const result = solve(game);
      expect(answerLotus(result, 0)).toBe(result);
      expect(hintLotus(result)).toBe(result);
      game = nextLotus(result);
    }
    expect(game.question).toBeUndefined();
    expect(game.review).toEqual([]);
    expect(new Set(game.petals)).toEqual(new Set(colors));
    expect(answerLotus(game, 0)).toBe(game);
  });

  it('возвращает ошибки и подсказки в конец, даже при нескольких повторах одного слова', () => {
    const start = startLotus();
    const first = start.question!;
    const miss = answerLotus(
      start,
      first.options.findIndex((c) => c !== first.target),
    );
    const second = switchLotus(miss);
    let game = nextLotus(solve(hintLotus(second)));
    expect(game.petals).toHaveLength(0);
    expect(game.review).toEqual([first.target, second.question!.target]);
    for (let i = 2; i < colors.length; i++) game = nextLotus(solve(game));
    expect(game.question!.target).toBe(first.target);
    game = nextLotus(solve(hintLotus(game)));
    expect(game.review).toHaveLength(2);
    game = nextLotus(solve(game));
    expect(game.question!.target).toBe(first.target);
    expect(nextLotus(solve(game)).petals).toHaveLength(colors.length);
  });

  it('смена направления сохраняет все слова и показанную подсказку', () => {
    const start = startLotus();
    const turned = switchLotus(start);
    expect(turned.question!.target).not.toBe(start.question!.target);
    expect(turned.waiting.at(-1)).toBe(start.question!.target);
    const hinted = hintLotus(turned);
    expect(switchLotus(hinted)).toBe(hinted);
    expect(solve(hinted).petals).toHaveLength(0);
  });
});
