import {
  ink,
  red,
  coral,
  gold,
  sky,
  blue,
  green,
  tan,
  oak,
  white,
  cream,
  path as p,
  line as l,
  box as b,
  oval as o,
  label as t,
  repeat as rep,
  rotate,
  mirror,
  use as u,
  arrow as a,
  spot,
  pair,
} from './shapes.mjs';
const walker = 'person-walking-facing-right-light',
  runner = 'person-running-facing-right-light';
const dot = (x, y, r = 7) => o(red, x, y, r) + o(white, x, y, r / 2);
const bar = l(ink, 'M6 57H94', 4);
const row = rep(5, (i) => o(blue, 14 + i * 18, 53, 8));
const point = (x) => bar + dot(x, 57, 9) + a(x, 14, x, 43);
const grid = (count, selected = count) =>
  rep(count, (i) =>
    o(i < selected ? red : '#b5b3ad', 18 + (i % 4) * 21, 30 + Math.floor(i / 4) * 21, 8),
  );
const time = (offset, year = false) => {
  const center = 2;
  const x = 10 + (center + offset) * 20;
  return (
    b(white, 1, 16, 98, 68, 6) +
    b(green, 1, 16, 98, 26, 6) +
    t(year ? 'Год' : 'День', 50, 35, 18, white) +
    b(red, x - 9, 44, 18, 22, 4) +
    rep(5, (i) => t(i + 5, 10 + i * 20, 60, 15, center + offset === i ? white : ink)) +
    dot(10 + center * 20, 74, 6)
  );
};
const distance = (far, apple = false) => {
  const obj = apple ? 'red-apple' : 'house';
  return (
    l('#bda977', 'M4 86H58L72 53H97', 3) +
    u(walker, 12, 65, 41) +
    u(obj, 40, 65, 46) +
    u(obj, 83, 40, 29) +
    a(far ? 82 : 40, far ? 5 : 12, far ? 82 : 40, far ? 27 : 44)
  );
};
const comp = (side) =>
  o(ink, 50, 50, 45) +
  o(white, 50, 50, 40) +
  t('С', 50, 26, 16) +
  t('Ю', 50, 85, 16) +
  t('В', 80, 56, 16) +
  t('З', 20, 56, 16) +
  rotate(side, a(50, 67, 50, 30), 50, 50);
const labelPrice = (s) =>
  p(green, 'M4 50L26 23H95V77H26Z') + o(cream, 22, 50, 6) + t(s, 63, 58, 21, white);
const steps = rep(4, (i) => b(blue, 6 + i * 22, 75 - i * 19, 21, 16 + i * 19, 3));
const building =
  b('#68a6b0', 23, 7, 54, 86, 3) +
  rep(8, (i) => b(white, 30 + (i % 2) * 23, 14 + Math.floor(i / 2) * 20, 16, 11, 2));
const city =
  u('office-building', 21, 37, 48) +
  u('office-building', 79, 37, 48) +
  p('#869aa7', 'M1 61H99V89H1Z');
const door = u('open-door', 66, 52, 79);
const border = l(ink, 'M50 4V19M50 30V45M50 56V71M50 82V97', 6);
const entrance = l(green, 'M12 12H88V88H12Z', 5);
const tree = (tall) =>
  u('deciduous-tree', 22, 69, 44) +
  u('deciduous-tree', 66, 52, 78) +
  a(tall ? 66 : 22, tall ? 1 : 14, tall ? 66 : 22, tall ? 21 : 48);
const flag =
  b('#ffca21', 2, 20, 96, 60, 3) +
  o('#5cc8ed', 50, 50, 25) +
  rep(5, (i) => rotate((i - 2) * 38, o(white, 50, 40, 3.8, 9))) +
  rep(4, (i) => rotate((i - 1.5) * 29, o(white, 50, 57, 3.2, 8)));
const group = (inward) =>
  u('group', 50, 51, 64) +
  (inward ? a(1, 51, 29, 51) + a(99, 51, 71, 51) : a(29, 51, 1, 51) + a(71, 51, 99, 51));
const bucket = (deep) =>
  b(sky, 5, deep ? 14 : 67, 90, 25 + (deep ? 53 : 0), 4) + a(50, deep ? 16 : 65, 50, 88, blue);
const width = (w) =>
  b(blue, 50 - w / 2, 36, w, 51, 5) + a(50, 24, 50 - w / 2, 24) + a(50, 24, 50 + w / 2, 24);
const blueDisk = o(blue, 50, 50, 41);
const wheel =
  o(ink, 50, 50, 47) +
  o(sky, 50, 50, 41) +
  rep(12, (i) => rotate(i * 30, o(ink, 50, 17, 5))) +
  u('sun', 50, 50, 45);

export const diagrams = {
  'near-apple': distance(false, true),
  'far-apple': distance(true, true),
  near: distance(false),
  far: distance(true),
  'long-pencil': u('pencils') + a(71, 44, 71, 29),
  'short-pencil': u('pencils') + a(65, 67, 48, 67),
  pencils:
    b(coral, 4, 14, 76, 15, 3) +
    p(tan, 'M80 14L99 22L80 29Z') +
    b(coral, 4, 60, 25, 15, 3) +
    p(tan, 'M29 60L48 67L29 75Z'),
  'short-tree': tree(false),
  'tall-tree': tree(true),
  clear: t('А', 50, 76, 80),
  blur: rep(4, (i) => t('А', 44 + 5 * i, 76, 80, '#8a8ba9')),
  kalmykia: flag,
  russia: b(white, 2, 20, 96, 60, 4) + b(blue, 2, 40, 96, 20) + b(red, 2, 60, 96, 20),
  'much-more': steps + a(10, 55, 73, 9),
  highest: steps + a(54, 14, 81, 14),
  very: steps + u('red-exclamation-mark', 35, 35, 45),
  neat:
    rep(
      3,
      (i) =>
        b([red, blue, green][i], 18 + 22 * i, 13, 20, 70, 2) + b(cream, 20 + 22 * i, 25, 16, 5),
    ) + l(oak, 'M8 87H92', 6),
  overflow: u('full') + p(coral, 'M9 34H43Q11 46 23 71Q9 73 9 34') + o(coral, 24, 81, 5),
  match: pair('red-apple', 'red-apple') + t('=', 50, 24, 22),
  many: grid(12),
  few: grid(2),
  'many-apples': rep(9, (i) => u('red-apple', 21 + (i % 3) * 29, 21 + Math.floor(i / 3) * 29, 34)),
  one: o(red, 50, 53, 15) + a(50, 6, 50, 35),
  all: grid(12),
  some: grid(12, 5),
  each: row + rep(5, (i) => a(14 + i * 18, 19, 14 + i * 18, 42, red, 3)),
  'same-count':
    rep(3, (i) => o(red, 24, 26 + i * 23, 9) + o(blue, 76, 26 + i * 23, 9)) + t('=', 50, 57),
  extra: row + dot(86, 53) + a(86, 17, 86, 39),
  remain: grid(12, 1) + a(18, 3, 18, 20),
  row,
  number: t('123', 50, 65, 46, green),
  address: pair('house', 'round-pushpin') + t('12', 33, 80, 22),
  'map-pin': u('round-pushpin'),
  storey: building + b(gold, 25, 49, 50, 19, 4) + a(5, 58, 26, 58),
  apartment: building + b(gold, 51, 52, 20, 15) + a(96, 60, 72, 60),
  street: city + l(white, 'M9 75H26M42 75H58M74 75H91', 4),
  square: city + u('fountain', 51, 58, 47),
  spacious: entrance + u('chair', 25, 69, 35) + a(28, 32, 82, 32),
  middle: row + spot(50, 53) + a(50, 14, 50, 42),
  front: row + a(68, 23, 91, 23) + spot(86, 53),
  behind: row + a(68, 23, 91, 23) + spot(14, 53),
  beside: u('house', 38, 54, 72) + spot(84, 74, 10),
  left: row + a(49, 24, 8, 24) + spot(14, 53),
  right: row + a(49, 24, 92, 24) + spot(86, 53),
  inside: entrance + spot(50, 50, 12),
  outside: l(green, 'M5 18H63V82H5Z', 5) + spot(83, 50, 10),
  opposite: pair('house', 'house') + a(12, 14, 44, 14) + a(88, 14, 56, 14),
  there: distance(true),
  here: distance(false),
  top: b(green, 9, 47, 82, 29, 4) + spot(50, 34, 10),
  below: b(green, 9, 21, 82, 29, 4) + spot(50, 67, 10),
  'from-below': b(green, 5, 45, 57, 14) + a(77, 88, 77, 18),
  around: u('house', 50, 50, 44) + rep(10, (i) => rotate(36 * i, o(green, 50, 9, 6))),
  north: comp(0),
  west: comp(-90),
  east: comp(90),
  wide: width(92),
  narrow: width(33),
  width: width(92),
  enter: door + u(walker, 18, 62, 47) + a(19, 27, 64, 27),
  exit: door + u('person-walking-light', 18, 62, 47) + a(64, 27, 13, 27),
  'come-here': u('person-standing', 22, 52, 66) + a(92, 52, 40, 52),
  towards: a(10, 50, 88, 50),
  backwards: a(90, 50, 12, 50),
  upwards: a(50, 90, 50, 10),
  downwards: a(50, 10, 50, 90),
  'there-back': a(10, 35, 90, 35) + a(90, 65, 10, 65),
  exchange: u('there-back'),
  approach: u(walker, 27, 55, 62) + u('house', 79, 58, 44) + a(20, 16, 65, 16),
  arrive: u(walker, 45, 56, 59) + u('house', 79, 58, 44) + u('check-mark', 46, 17, 32),
  depart: u('waving-hand', 23, 48, 42) + u(walker, 78, 49, 61) + a(28, 83, 77, 83),
  meet: pair(walker, 'person-walking-light') + a(12, 16, 43, 16) + a(88, 16, 57, 16),
  follow: pair(walker, walker) + a(12, 15, 49, 15),
  chase: u(runner, 25, 52, 54) + mirror(u('goat', 25, 52, 54)) + a(12, 15, 58, 15),
  lead: pair(walker, walker) + a(75, 5, 75, 31),
  gather: group(true),
  scatter: group(false),
  fast: u('dashing-away', 22, 53, 47) + u(runner, 64, 51, 83),
  race: u(runner, 30, 31, 51) + u(runner, 54, 71, 51) + u('chequered-flag', 85, 31, 34),
  downhill: p(green, 'M5 29L96 91H5Z') + a(21, 9, 90, 56),
  'cross-river': u('river') + u('canoe', 49, 61, 44) + a(77, 47, 24, 47),
  'cross-road':
    b(ink, 3, 26, 94, 50) + rep(5, (i) => b(white, 26, 29 + 9 * i, 48, 6)) + a(13, 89, 13, 14),
  'moon-clock': u('mantelpiece-clock') + b(green, 6, 43, 88, 35, 6) + t('24 ч', 50, 69, 26, white),
  'arrow-result': u('clipboard', 25, 50, 47) + a(42, 50, 67, 50) + u('check-mark', 83, 50, 34),
  start: point(9),
  end: point(91),
  first: row + spot(14, 53) + a(14, 13, 14, 40),
  finish: u('chequered-flag'),
  before: point(15) + o(ink, 50, 57, 10),
  after: point(85) + o(ink, 50, 57, 10),
  then: point(68),
  during: bar + b(green, 19, 47, 62, 19, 5) + a(22, 28, 75, 28),
  soon: point(66) + o(ink, 50, 57, 8),
  sometimes: rep(7, (i) => o(i === 0 || i === 4 ? red : '#a7c7ce', 8 + i * 14, 52, 6)),
  now: point(50),
  'long-ago': point(9) + o(ink, 80, 57, 10),
  past: point(23) + o(ink, 80, 57, 10),
  recent: point(52) + o(ink, 80, 57, 10),
  'just-now': point(61) + o(ink, 80, 57, 10),
  year: u('calendar') + b(white, 15, 39, 70, 42, 3) + t('365', 50, 71, 28),
  month: u('spiral-calendar'),
  'this-year': time(0, true),
  'next-year': time(1, true),
  'last-year': time(-1, true),
  'year-before': time(-2, true),
  today: time(0),
  tomorrow: time(1),
  yesterday: time(-1),
  'day-after': time(2),
  price: labelPrice('₽'),
  cheap: labelPrice('10 ₽'),
  expensive: labelPrice('900 ₽'),
  rouble: o(gold, 50, 50, 43) + o('#ffe594', 50, 50, 36) + t('₽', 50, 70, 58, oak),
  whole: blueDisk,
  half: p(blue, 'M50 9A41 41 0 0 1 50 91Z') + l(ink, 'M50 9V91', 2),
  cause: u('cloud-with-rain', 22, 51, 46) + a(42, 50, 61, 50) + u('puddle', 80, 51, 42),
  steps,
  heavy:
    b(ink, 11, 37, 78, 52, 9) +
    o(ink, 50, 32, 22) +
    o(cream, 50, 29, 13) +
    t('50 кг', 50, 71, 24, white),
  podium:
    b(blue, 5, 55, 30, 33) +
    b(gold, 35, 30, 30, 58) +
    b(coral, 65, 66, 30, 22) +
    t('2', 20, 76) +
    t('1', 50, 51) +
    t('3', 80, 84),
  reply: t('?', 21, 65, 42) + a(36, 50, 62, 50) + u('speech-balloon', 80, 50, 43),
  domino: rep(4, (i) =>
    rotate(i * 15, b(i % 2 ? green : coral, 8 + i * 20, 28, 13, 50, 3), 14 + i * 20, 78),
  ),
  flat: l(green, 'M5 53H95', 9),
  straight: l(green, 'M14 87L86 13', 8),
  round: blueDisk,
  bend: l(green, 'M8 26C35 2 80 32 41 49S52 98 92 70', 9),
  sway: u('tulip', 50, 64, 68) + a(47, 20, 12, 20) + a(53, 20, 88, 20),
  deep: bucket(true),
  shallow: bucket(false),
  border,
  monument:
    b('#6e859f', 16, 79, 68, 12) + p(ink, 'M34 79L41 20L50 6L59 20L66 79Z') + u('star', 50, 41, 23),
  'lost-key': u('key', 25, 66, 53) + l(red, 'M35 42Q59 88 87 36', 3) + t('?', 75, 34, 34),
  maze: l(green, 'M8 8H92V92H8V25H72V73H29V45H54', 6) + spot(50, 60, 5),
  cycle: u('counterclockwise-arrows-button'),
  zodiac: wheel,
  sectors:
    blueDisk + p(gold, 'M50 50V9A41 41 0 0 1 91 50Z') + p(coral, 'M50 50H91A41 41 0 0 1 34 88Z'),
  spots: rep(25, (i) =>
    o([blue, green, coral, gold][i % 4], 14 + (i % 5) * 18, 14 + Math.floor(i / 5) * 18, 8),
  ),
  patches: u('spots'),
  choose: row + u('check-mark', 50, 21, 34),
  sound: u('speaker-high-volume'),
};
