import { expect, it } from 'vitest';
import { markChanges, personalMarks, systemMarks } from './audio-marks';

it('читает прежние отметки и пропускает удалённые и чужие ключи', () => {
  expect(
    personalMarks(
      {
        'mark:a:49': '1',
        'mark:a:48': '',
        'mark:a:0': 'title:1',
        'mark:a:other:12': '1',
        'mark:a:-2': '1',
        'mark:b:17': '1',
      },
      'a',
    ),
  ).toEqual([
    { time: 0, title: '1', system: false },
    { time: 49, title: '', system: false },
  ]);
});

it('обменивает метки местами одним изменением на секунду и очищает только личные', () => {
  const before = [
    { time: 11, title: 'Слова', system: false },
    { time: 12, title: 'Диалог', system: false },
    { time: 13, title: 'Удалить', system: false },
    { time: 14, title: 'Урок', system: true },
    { time: 15, title: 'Текст', system: false },
  ];
  const changes = markChanges(
    before,
    [
      { time: '0:12', title: ' Слова ' },
      { time: '0:11', title: 'Диалог' },
      { time: '0:15', title: 'Текст' },
      { time: '0:16', title: '  ' },
    ],
    100,
  );
  expect(Object.fromEntries(changes)).toEqual({
    11: 'title:Диалог',
    12: 'title:Слова',
    13: '',
    16: '1',
  });
});

it('отвергает неверное время, повтор секунды и выход за пределы записи', () => {
  const row = (time: string) => ({ time, title: '' });
  for (const time of ['-1:00', '0:60', 'мин', '1:00']) {
    expect(() => markChanges([], [row(time)], 60)).toThrow();
  }
  expect(() => markChanges([], [row('0:48'), row('00:48')], 60)).toThrow(/уже есть/);
});

it('открывает только явно включённые проверенные метки урока с точным временем', () => {
  const cue = { time: 2.76, title: 'Слова', draft: false };
  expect(systemMarks([cue, { ...cue, system: true, draft: true }], 10)).toEqual([]);
  expect(systemMarks([{ ...cue, system: true }], 10)).toEqual([
    { time: 2.76, title: 'Слова', system: true },
  ]);
});
