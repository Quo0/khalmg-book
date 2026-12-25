import mapping from '../../../../../content/pkkya-1/sections.json';
import rows from '../../../../../content/pkkya-1/rows.json';
import extra21 from '../../../../../content/pkkya-1/21-extra.json';
import { decks } from '../../../../../content/pkkya-1/decks';

export interface Section {
  id: string;
  title: string;
  start: number;
  end: number;
  lesson?: number;
  grammar?: number;
  topic?: string;
  vocab?: number;
  vocabEnd?: number;
}
export interface Crop {
  top: number;
  bottom: number;
  word: number;
  wordStart?: number;
  translation: number;
}
export interface Entry {
  id: string;
  topic?: 'colors';
  lesson: number;
  number: number;
  page: number;
  word: string;
  ipa: string;
  pos: string;
  ru: string;
  crop?: Crop;
}
export const sections: Section[] = mapping;
export const lessons = sections.filter((s) => s.lesson);
export function sectionAt(page: number) {
  return sections.find((s) => s.start <= page + 1 && s.end >= page + 1);
}
export const catalog: Entry[] = lessons.flatMap((s) => {
  let n = 0;
  const entries: Entry[] = rows
    .filter((r) => sectionAt(r.page)?.id === s.id)
    .flatMap((r) =>
      r.rows.slice(1).map((bottom, i) => {
        const number = ++n;
        const [word = '', ipa = '', pos = '', ru = ''] = decks[s.lesson!]?.[number - 1] ?? [];
        return {
          id: 'p1-' + s.lesson + '-' + number,
          lesson: s.lesson!,
          number,
          page: r.page,
          word,
          ipa,
          pos,
          ru,
          // The printed number column is wider from row 10 onwards.
          crop: {
            top: r.rows[i],
            bottom,
            wordStart: r.wordStart?.[number < 10 ? 0 : 1],
            word: r.word,
            translation: r.translation,
          },
        };
      }),
    );
  // Дополнительные слова напечатаны после основной таблицы, нумерация своя.
  if (s.lesson === 21) {
    extra21.forEach(([word, ipa, pos, ru], index) => {
      entries.push({
        id: 'p1-21-extra-' + (index + 1),
        lesson: 21,
        number: index + 1,
        page: 214,
        word,
        ipa,
        pos,
        ru,
      });
    });
  }
  return entries;
});
export const specialLetters = 'әөүһҗң'.split('');
export const alphabet =
  'а а|ә æ|б be|в ve|г ge|һ he|д de|е je|ж že|җ ž|з ze|и i|й ij|к ka|л el|м em|н en|ң aŋ|о o|ө ö|п pe|р er|с es|т te|у u|ү ü|ф ef|х xa|ц ce|ч če|ш še|ъ твёрдый_знак|ы ı|ь мягкий_знак|э e|ю ju|я ja'
    .split('|')
    .map((v) => v.split(' '));
export const grammarOne = [
  'Указательные местоимения эн и тер',
  'Порядок слов в простом предложении',
  'Общий вопрос',
  'Отрицание',
  'Альтернативный вопрос',
  'Специальный вопрос',
];
export const referencePages: [number, string][] = [
  [304, 'Склонение существительных'],
  [306, 'Лично-притяжательное склонение'],
  [309, 'Личные местоимения'],
  [310, 'Определительные местоимения'],
  [311, 'Количественные числительные'],
  [313, 'Собирательные числительные'],
  [314, 'Залог'],
  [316, 'Временные формы глагола'],
  [317, 'Наклонение глагола'],
  [318, 'Спряжение глагола'],
  [319, 'Вид глагола'],
  [320, 'Деепричастия'],
];
export const controls = [
  292, 292, 293, 293, 294, 294, 295, 295, 296, 296, 297, 297, 298, 299, 299, 300, 300, 301, 301,
  302, 302, 302,
];
export const exercisePages = [27, 28, 28, 28, 29, 30, 30];
export abstract class OfflineShell {
  abstract ready(): Promise<boolean>;
}
export abstract class BookRepository {
  abstract bytes(section: Section): Promise<{ bytes: Uint8Array; first: number }>;
  abstract clear(): Promise<void>;
  abstract saved(): Promise<{ ids: string[]; whole: boolean }>;
  abstract download(s: Section): Promise<'book' | 'section'>;
  abstract remove(s: Section): Promise<void>;
}
export abstract class DocumentRenderer {
  abstract render(
    page: number,
    width: number,
    crop?: Crop,
    side?: 'k' | 'r' | 'all',
  ): Promise<string>;
  abstract reset(): void;
}
