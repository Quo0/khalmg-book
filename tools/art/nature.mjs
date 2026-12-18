import {
  ink,
  red,
  coral,
  gold,
  sky,
  blue,
  green,
  mint,
  tan,
  oak,
  dark,
  white,
  cream,
  path as p,
  line as l,
  box as b,
  oval as o,
  group,
  repeat as rep,
  rotate,
  use as u,
  arrow as a,
  spot,
} from './shapes.mjs';
import { readFileSync } from 'node:fs';
import fluent from '@iconify-json/fluent-emoji-flat/icons.json' with { type: 'json' };

function bird(body, wing, chest, tail, beak = gold) {
  return (
    l(oak, 'M37 69V83H29M51 69V83H44', 3) +
    p(wing, 'M59 56L97 62L95 73L56 65Z') +
    o(body, 46, 54, 30, 22) +
    o(chest, 41, 62, 18, 14) +
    p(wing, 'M31 49Q57 33 82 59Q43 69 31 49') +
    o(body, 27, 36, 16) +
    o(white, 21, 34, 4) +
    o(ink, 21, 34, 3) +
    p(beak, 'M13 34L0 40L14 43Z') +
    tail
  );
}
function weasel(fur, face) {
  return (
    l(dark, 'M55 63Q91 74 87 36', 13) +
    l(dark, 'M28 58V78H20M56 59V78H48', 8) +
    o(fur, 47, 55, 30, 15) +
    o(fur, 25, 48, 13, 22) +
    o(fur, 16, 24, 7) +
    o(fur, 34, 24, 7) +
    o(face, 25, 35, 18, 14) +
    l(dark, 'M11 33Q26 42 39 33', 7) +
    o(white, 17, 34, 2) +
    o(white, 33, 34, 2) +
    o(cream, 25, 42, 8, 5) +
    o(ink, 25, 40, 4, 3)
  );
}
const grass =
  p(
    mint,
    'M18 82Q17 60 4 41Q29 47 35 71Q39 25 24 11Q53 23 51 67Q66 25 89 21Q69 44 66 66L95 47L77 82Z',
  ) + l(green, 'M5 83H95M22 61L35 81M52 80L64 58', 5);

const water = p(blue, 'M2 62Q27 51 50 61T98 58V93H2Z') + l(sky, 'M9 73H22M36 81H59M61 70H87', 3);
const greens = p(mint, 'M2 56Q33 41 98 62V91H2Z');
const bank =
  p(green, 'M0 13H100V87H0Z') +
  p(sky, 'M0 30Q55 21 100 31V68Q55 54 0 70Z') +
  u('person-standing', 25, 73, 43);
const field =
  p(tan, 'M2 48H98V90H2Z') +
  rep(5, (i) => l(gold, 'M' + (21 + 15 * i) + ' 49L' + (2 + 23 * i) + ' 89', 5));
const wind = l(
  '#559cb1',
  'M9 38H54C89 38 62 2 52 24M5 52H79C107 52 89 18 76 33M15 66H56C80 66 64 92 49 81',
  6,
);
const cotton =
  o('#ded8c4', 50, 52, 41, 30) +
  rep(6, (i) => o(white, 24 + 26 * (i % 3), 34 + 23 * Math.floor(i / 3), 20));
const pond = o(sky, 50, 64, 47, 20) + l(white, 'M19 65H41M61 71H80', 3);
const commonLeg = l(oak, 'M39 61V83H26M58 62V83H49', 5);
const udder = (r) =>
  p('#fffaf5', 'M9 9H91V34Q44 63 9 34Z') +
  l(oak, 'M10 15V86M90 15V86', 8) +
  rep(3, (i) => b('#e67f7a', 31 + 15 * i, r + 32, 9, 23, 4)) +
  o('#faa494', 50, 38, r + 4, r);
const steppe = readFileSync('public/steppe.svg', 'utf8')
  .replace(/^<svg[^>]*>/, '')
  .replace('</svg>', '');
export const nature = {
  saiga:
    '<image width="100" height="100" href="data:image/webp;base64,' +
    readFileSync('content/pkkya-1/art/saiga.webp').toString('base64') +
    '"/>',
  steppe: group('translate(-40 9) scale(.195)', steppe),
  grass,
  'tall-grass': grass + u('wheat', 28, 40, 66) + u('wheat', 73, 41, 75),
  leaf: rotate(38, o(mint, 50, 50, 27, 42) + l(green, 'M50 95V17M50 53L32 36M50 69L69 52', 4)),
  'bare-tree': l(oak, 'M50 88V17M50 53L25 29M50 42L71 18M50 71L86 46M50 71L16 43', 6),
  wheat:
    l(green, 'M50 80V18M50 97L37 60M50 97L62 60', 4) +
    rep(8, (i) =>
      rotate(
        i % 2 ? 34 : -34,
        o(tan, i % 2 ? 59 : 41, 19 + 7 * i, 6, 11),
        i % 2 ? 59 : 41,
        19 + 7 * i,
      ),
    ) +
    o(gold, 50, 12, 5, 11),
  'red-paint': o(red, 50, 50, 39),
  'green-paint': o(mint, 50, 50, 39),
  'blue-paint': o(blue, 50, 50, 39),
  'grey-paint': o('#888f98', 50, 50, 39),
  'yellow-paint': o('#ffd227', 50, 50, 39),
  'white-paint': o('#c9c4b8', 50, 50, 41) + o('#fff', 50, 50, 39),
  'black-paint': o('#11141d', 50, 50, 39),
  horns:
    l(oak, 'M45 73Q3 64 9 20M55 73Q97 64 91 20', 11) +
    l(tan, 'M44 70Q14 61 10 16M56 70Q86 61 90 16', 6) +
    o(cream, 50, 74, 19, 10),
  sable: weasel('#603736', '#895939'),
  ferret: weasel('#a37756', cream),
  bay: u('horse'),
  palomino: group(
    'scale(3.125)',
    fluent.icons.horse.body
      .replaceAll('#1c1c1c', '#fffef3')
      .replaceAll('#a56953', '#efb94d')
      .replaceAll('#6d4534', '#d49434'),
  ),
  gopher:
    l(tan, 'M48 77Q93 84 78 53', 11) +
    commonLeg +
    o(tan, 49, 56, 22, 32) +
    o(cream, 41, 61, 13, 24) +
    o(oak, 54, 17, 8) +
    o(tan, 41, 28, 21, 16) +
    o(ink, 20, 29, 4) +
    o(ink, 35, 24, 4) +
    l(oak, 'M51 47L32 53', 5),
  jerboa:
    l(tan, 'M54 61Q101 87 93 23', 4) +
    o(dark, 92, 21, 5, 9) +
    o(tan, 48, 53, 24, 18) +
    o(cream, 45, 59, 15, 12) +
    o(tan, 27, 27, 6, 19) +
    o(tan, 43, 26, 8, 21) +
    o(tan, 31, 43, 21, 15) +
    o(ink, 23, 39, 5) +
    o(ink, 11, 45, 3) +
    l(oak, 'M57 55L44 67L68 88H36M33 53L20 61', 5),
  crow: bird('#363849', ink, '#363849', '', ink),
  magpie: bird(
    ink,
    '#173f43',
    white,
    p(ink, 'M53 51L100 82L95 84L45 62') + o(white, 56, 51, 12, 5),
    ink,
  ),
  sparrow: bird(tan, oak, cream, l(dark, 'M17 29L33 33M46 47L53 54M54 46L61 53', 3), oak),
  lark: bird(
    '#bd8954',
    '#995635',
    cream,
    p(oak, 'M18 27L28 10L32 22L39 16L37 31Z') + l(tan, 'M27 54L31 59M32 64L38 68', 3),
  ),
  pigeon: bird(
    '#8996b6',
    '#556284',
    '#a9b5ce',
    l(green, 'M19 47L40 42', 7) + l(ink, 'M57 49L54 59M63 51L60 57', 3),
  ),
  gull:
    o(white, 45, 53, 32, 14) +
    o(white, 24, 39, 13) +
    p(gold, 'M15 36L1 41L18 43Z') +
    o(ink, 21, 37, 2) +
    p('#99b7c8', 'M35 52Q58 8 95 18L60 54L92 64Q42 63 35 52') +
    p(ink, 'M78 20L96 16L80 34Z') +
    l(blue, 'M12 79Q25 72 43 79T88 79'),
  crane:
    l(ink, 'M48 48V94M65 48V94M25 14Q23 50 48 45', 5) +
    o('#92a5bd', 57, 46, 27, 15) +
    o(white, 26, 15, 9) +
    o(red, 26, 10, 7, 4) +
    o(ink, 24, 15, 3) +
    p(oak, 'M19 15L1 19L19 19Z') +
    p(ink, 'M49 44Q70 31 92 64L60 54Z'),
  'kite-bird':
    p(oak, 'M44 41L4 13L20 52L42 56L26 89L50 77L74 89L59 56L80 52L96 13L56 41Z') +
    o(tan, 50, 42, 10, 22) +
    l(dark, 'M15 28L24 45L34 47M85 28L76 45L66 47'),
  flying: u('dove', 50, 45, 88) + u('cloud', 20, 76, 41),
  'yellow-leaf': rotate(
    38,
    o(gold, 50, 50, 27, 42) + l(oak, 'M50 95V17M50 53L32 36M50 69L69 52', 4),
  ),
  'wave-wing': u('wing', 44, 48, 83) + l(blue, 'M69 51Q88 57 87 75M59 61Q73 68 72 82', 4),
  udder: udder(16),
  'udder-full': udder(27),
  'milk-letdown': udder(20) + l(white, 'M36 72V95M65 72V95', 6) + u('pinching-hand', 48, 64, 43),
  blackberry:
    u('leaf', 60, 24, 51) +
    rep(4, (i) =>
      rep(
        4 - i,
        (j) =>
          o('#3f3252', 24 + 9 * i + 18 * j, 34 + 15 * i, 12) +
          o('#8071a4', 20 + 9 * i + 18 * j, 31 + 15 * i, 4),
      ),
    ),
  twig: l(oak, 'M14 90Q22 50 84 11M44 42L37 19M33 58L70 48', 5) + u('leaf', 76, 42, 27),
  bud:
    l(green, 'M50 86V44', 6) +
    o(red, 50, 31, 16, 22) +
    p(mint, 'M50 68Q22 69 21 47Q47 49 50 68Q52 48 77 47Q72 67 50 68'),
  seeds: rep(6, (i) => rotate(30 * i, o(oak, 50, 24, 7, 11))),
  cotton,
  'wind-lines': wind,
  'dark-cloud':
    o('#4a5673', 35, 57, 31, 20) + o('#58617c', 46, 43, 24) + o('#474a63', 70, 55, 27, 22),
  blizzard: u('cloud-with-snow', 50, 42, 88) + u('wind-lines', 58, 69, 60),
  frost: u('twig') + u('snowflake', 55, 48, 68),
  sky: b(sky, 4, 11, 92, 78, 14) + u('cloud', 34, 42, 51) + u('cloud', 67, 60, 46),
  'clear-sky': b(sky, 4, 11, 92, 78, 14) + u('sun', 50, 44, 58) + greens,
  day: u('sun', 50, 34, 64) + greens,
  twilight:
    b('#7b639c', 4, 11, 92, 78, 14) +
    o(coral, 50, 66, 21) +
    p(ink, 'M4 62Q65 78 96 55V88H4Z') +
    u('star', 31, 31, 14),
  'sun-rays': u('sun', 23, 20, 43) + l(gold, 'M41 39L72 88M54 32L95 65M25 54L36 89', 6) + greens,
  'sprout-sun': u('sun', 69, 28, 49) + u('seedling', 40, 61, 81),

  hill: p(mint, 'M1 86Q43 -43 99 86Z') + u('deciduous-tree', 55, 28, 40),
  ravine: p(mint, 'M4 19Q28 19 51 77Q74 19 96 19V87H4Z') + p(green, 'M4 19Q38 56 41 87H4Z'),
  'move-camp': u('yurt', 28, 61, 52) + u('two-hump-camel', 72, 63, 59) + a(29, 20, 79, 20),
  'wet-dry':
    u('sun', 50, 23, 47) + u('puddle', 25, 72, 48) + a(41, 76, 62, 76) + u('dry', 81, 68, 39),
  meadow: greens + rep(5, (i) => u('tulip', 14 + i * 18, 53 + (i % 2) * 13, 30)),
  forest:
    u('evergreen-tree', 29, 41, 62) +
    u('deciduous-tree', 68, 49, 79) +
    u('evergreen-tree', 38, 61, 69),
  earth: field + u('seedling', 54, 30, 49),
  field: field + rep(5, (i) => u('wheat', 13 + i * 18, 35, 39)),
  river:
    greens +
    p(blue, 'M45 34C-17 72 133 63 18 93H82C128 60 7 67 58 34Z') +
    u('deciduous-tree', 19, 35, 44),
  'bank-near': bank + spot(51, 74),
  'bank-far': bank + spot(51, 20),
  lake: greens + pond + u('evergreen-tree', 20, 34, 39),
  puddle: pond + u('droplet', 52, 32, 36),
  mud: o(tan, 50, 63, 46, 22) + o(oak, 39, 61, 25, 11) + u('footprints', 49, 44, 64),
  marsh: pond + u('reeds', 30, 43, 64) + u('frog', 67, 51, 36),
  reeds:
    grass +
    rep(
      3,
      (i) => b(green, 20 + 25 * i, 20 + i * 4, 4, 63) + b(oak, 16 + 25 * i, 5 + i * 6, 12, 32, 5),
    ),
  flow: water + a(20, 40, 84, 40),
  waves: rep(3, (i) => l(blue, 'M6 ' + (30 + 19 * i) + 'q11 -14 22 0t22 0t22 0t22 0', 8)),
  flood: u('house', 50, 39, 71) + water,
  drip: rep(3, (i) => u('droplet', 30 + 20 * (i % 2), 14 + i * 32, 34)),
  drizzle:
    u('cloud', 50, 30, 74) +
    rep(12, (i) =>
      l(blue, 'M' + (20 + (i % 6) * 12) + ' ' + (54 + 18 * Math.floor(i / 6)) + 'l-5 10', 2),
    ),
  dew: u('leaf') + u('droplet', 53, 46, 42) + u('droplet', 28, 61, 22),
  dry:
    p(tan, 'M4 47H96V88H4Z') +
    l(oak, 'M25 49L46 65L66 49M46 64L44 77L63 88M46 64L76 74L91 61') +
    u('sun', 52, 23, 48),
  'spring-water': u('rock', 42, 51, 82) + pond + p(blue, 'M34 42Q62 31 67 67H55Q54 41 34 49Z'),
  evaporation: pond + a(35, 52, 35, 22, blue) + a(60, 47, 60, 14, blue),
  dust:
    rep(24, (i) => o(tan, 9 + ((i * 19) % 80), 22 + ((i * 23) % 56), 2 + (i % 4))) +
    l(oak, 'M10 80H88'),
  sand:
    p('#e7a74b', 'M3 78Q15 35 52 47Q85 63 97 78Z') +
    p(gold, 'M2 78Q41 55 58 36Q77 12 98 75Z') +
    rep(12, (i) => o(tan, 31 + ((i * 11) % 60), 57 + ((i * 9) % 19), 2)),
  burrow: p(tan, 'M3 84Q53 -28 97 84Z') + o(dark, 50, 68, 24, 17) + u('grass', 15, 74, 26),
  steamer: u('ship', 50, 58, 77) + water + u('smoke', 62, 19, 39),
  smoke: l('#93a4ad', 'M45 89Q59 72 41 56T49 11M69 69Q51 46 69 36T72 7', 10),
  shadow: greens + o(green, 66, 76, 31, 9) + u('deciduous-tree', 33, 44, 75),
};
