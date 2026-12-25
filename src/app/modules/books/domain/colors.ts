import type { Entry } from './book';

// У тематических карточек собственные ключи. В уроках у «көк» и «ноһан»
// есть дополнительные значения, здесь оставляем только названия цветов.
const shades = [
  ['white', 'цаһан', 'белый', '#ffffff'],
  ['black', 'хар', 'чёрный', '#101114'],
  ['yellow', 'шар', 'жёлтый', '#ffda29'],
  ['red', 'улан', 'красный', '#e62d32'],
  ['orange', 'оштв', 'оранжевый', '#ff8517'],
  ['green', 'ноһан', 'зелёный', '#209f51'],
  ['blue', 'көк', 'синий', '#2452da'],
  ['sky', 'цеңкр', 'голубой', '#65c9fa'],
  ['violet', 'чүүкл', 'фиолетовый', '#843bcc'],
  ['gray', 'бор', 'серый', '#92969b'],
  ['brown', 'күрң', 'коричневый', '#814528'],
];

const wheel = shades.map(
  ([, , , hex], i) =>
    hex + ' ' + (100 * i) / shades.length + '% ' + (100 * (i + 1)) / shades.length + '%',
);

export const colors: (Entry & { paint: string })[] = [
  ['name', 'өңг', 'цвет', 'conic-gradient(' + wheel.join(',') + ')'],
  ...shades,
].map(([key, word, ru, paint], i) => ({
  id: 'color-' + key,
  topic: 'colors',
  lesson: 0,
  page: 0,
  number: i + 1,
  word,
  ru,
  ipa: '',
  pos: i === 0 ? 'сущ.' : 'прил.',
  paint,
}));
