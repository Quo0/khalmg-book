import { describe, expect, it } from 'vitest';
import exercises from '../../../../../content/pkkya-1/exercises.json';
import { lessons } from './book';
import { grammarLessons } from './grammar-index';
import {
  editSlot,
  emptyAttempt,
  evaluate,
  grammarSteps,
  insertToken,
  parseLine,
  prepareQuestion,
} from './grammar';

describe('Практика грамматики', () => {
  it('для каждого урока книги есть отдельный набор в порядке учебника', () => {
    expect([...grammarLessons.keys()]).toEqual(lessons.map((section) => section.lesson));
  });

  it.each([
    ['Эн ширә[й]?', 'completeWord'],
    ['Эн ширә[й]? Эн багш[ий]? Эн сандл[ый]?', 'completeWord'],
    ['торһн[а], көвүн[ә], чон[ын], киилг[ин].', 'completeWord'],
    ['[Эн] махла.', 'completeSentence'],
    ['Тер [юмб]?', 'completeSentence'],
    ['[Тер] оютн[ый]?', 'completeSentence'],
    ['Эн [юн] сандл[в]?', 'completeSentence'],
    ['Эн ширә[й]? [Тер] оютн[ый]?', 'completeSentence'],
    ['[Эн] [көвүн] [багш].', 'completeSentence'],
  ])('определяет вид дополнения по содержимому пропусков · %s', (line, kind) => {
    const item = { id: 'test', line, extra: ['биш'], prompt: '', why: '', page: 26 };
    expect(parseLine(item).kind).toBe(kind);
  });

  for (const [number, load] of grammarLessons) {
    it('урок ' + number + ' · каждая фраза собирается из банка и имеет источник', async () => {
      const { default: lesson } = await load();
      expect(lesson.lesson).toBe(number);
      const section = lessons.find((s) => s.lesson === number)!;
      const ids = new Set<string>();
      expect(lesson.units.length).toBeGreaterThan(0);
      expect(new Set(lesson.units.map((u) => u.id)).size).toBe(lesson.units.length);
      for (const unit of lesson.units) {
        expect(unit.title.trim()).toBeTruthy();
        expect(unit.focus.trim()).toBeTruthy();
        expect(unit.items.length).toBeGreaterThan(0);
        expect(unit.rule).toBeGreaterThanOrEqual(section.grammar!);
        expect(unit.rule).toBeLessThan(section.end);
      }
      for (const { unit, item } of grammarSteps(lesson)) {
        const key = unit.id + '/' + item.id;
        expect(ids.has(key), key).toBe(false);
        ids.add(key);
        expect(item.prompt.trim(), key).toBeTruthy();
        expect(item.why.trim(), key).toBeTruthy();
        expect(item.page, key).toBeGreaterThanOrEqual(section.start - 1);
        expect(item.page, key).toBeLessThan(section.end);
        if (item.exercise) {
          expect(
            exercises.some(
              (e) =>
                e.lesson === number &&
                e.kind === 'lesson' &&
                e.number === item.exercise &&
                e.page <= item.page &&
                item.page <= e.endPage,
            ),
            key,
          ).toBe(true);
        }
        expect(item.line.replace(/\[[^\s\[\]]+\]/gu, ''), key).not.toMatch(/[\[\]]/u);
        expect(item.line, key).toBe(item.line.trim().normalize('NFC'));
        expect(item.line, key).not.toMatch(/[A-Za-z\u00ad\ufffd]|\s{2}/u);
        const q = prepareQuestion(item);
        expect(q.answers.length, key).toBeGreaterThan(0);
        expect(new Set(q.bank).size, key).toBeGreaterThan(1);
        if (item.extra) {
          expect(item.letters).not.toBe(true);
          expect(new Set(item.extra).size, key).toBe(item.extra.length);
          for (const token of item.extra) {
            expect(token.trim(), key).toBeTruthy();
            expect(token, key).toMatch(/^[\p{Script=Cyrillic}-]+$/u);
            expect(q.answers, key).not.toContain(token);
          }
          if (q.answers.length === 2) expect([5, 6], key).toContain(q.bank.length);
        }
        const line = q.words
          .map((w) => w.map((p) => (p.slot < 0 ? p.literal : q.answers[p.slot])).join(''))
          .join(' ');
        expect(line, key).toBe(q.solution);
        let state = emptyAttempt(q);
        for (const token of q.answers) {
          expect(evaluate(q, state), key).toBeUndefined();
          const i = q.bank.findIndex((s, n) => s === token && !state.slots.includes(n));
          expect(i, key).toBeGreaterThanOrEqual(0);
          state = insertToken(q, state, i);
        }
        expect(evaluate(q, state)?.correct, key).toBe(true);
      }
    });
  }
  it('соединяет частицы с основой и сохраняет пунктуацию', async () => {
    const lesson = (await grammarLessons.get(1)!()).default;
    const steps = grammarSteps(lesson);
    const solutions = steps.map((s) => parseLine(s.item).solution);
    expect(solutions).toEqual(
      expect.arrayContaining([
        'Эн ширәй?',
        'Эн сандлый?',
        'Эн багший?',
        'Эн кемб?',
        'Эн юн сандлв?',
        'Тер цаасн биш, тер дегтр.',
      ]),
    );
    const second = (await grammarLessons.get(2)!()).default;
    expect(grammarSteps(second).map((s) => parseLine(s.item).solution)).toEqual(
      expect.arrayContaining([
        'Эн кенә һосмб?',
        'киилгин',
        'хөөнә',
        'сөөһин',
        'Яһсн сәәхн күүкмб!',
      ]),
    );
  });
  it('повторяющиеся буквы можно менять местами, но каждую кнопку используем один раз', async () => {
    const lesson = (await grammarLessons.get(2)!()).default;
    const step = grammarSteps(lesson).find((s) => s.item.line === '[хөөнә]')!;
    const q = prepareQuestion(step.item);
    const pos = q.bank.indexOf('ө');
    let state = insertToken(q, editSlot(emptyAttempt(q), 1), pos);
    expect(insertToken(q, state, pos)).toBe(state);
    state = insertToken(q, state, q.bank.lastIndexOf('ө'));
    for (const token of ['н', 'ә', 'х']) state = insertToken(q, state, q.bank.indexOf(token));
    expect(evaluate(q, state)?.correct).toBe(true);
    state = editSlot(state, 1);
    expect(evaluate(q, state)).toBeUndefined();
    state = editSlot(state, 0);
    state = insertToken(q, state, pos);
    state = insertToken(q, state, q.bank.indexOf('х'));
    expect(evaluate(q, state)).toEqual({
      matches: [false, false, true, true, true],
      correct: false,
    });
  });
});
