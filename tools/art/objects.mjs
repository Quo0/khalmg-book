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
  dark,
  white,
  cream,
  path as p,
  line as l,
  box as b,
  oval as o,
  label as t,
  group,
  repeat as rep,
  rotate,
  use as u,
  arrow as a,
  pair,
} from './shapes.mjs';
const shirt =
  p(blue, 'M31 10L45 16H55L69 10L96 23L87 52L74 46V91H26V46L13 52L4 23Z') +
  l(ink, 'M50 20V89', 2) +
  p(sky, 'M29 11L36 5L50 17L64 5L71 11L60 30L50 19L40 30Z') +
  rep(4, (i) => o(white, 54, 33 + i * 15, 2));
const bowl =
  p(blue, 'M4 35Q10 78 39 80H61Q90 78 96 35Z') +
  b(ink, 31, 76, 38, 7, 3) +
  o(sky, 50, 35, 46, 12) +
  l(white, 'M16 57Q50 73 84 57', 4);
const fabric = (color, shade) =>
  p(color, 'M27 10H93L69 86L4 90Z') +
  p(shade, 'M33 10H47L18 89L9 89ZM65 10H89L60 86L39 88Z') +
  l(cream, 'M14 82L58 78', 2);
const dress = (c, trim, open) =>
  p(
    c,
    'M39 7L22 14L3 55L17 61L31 28L29 41L13 87Q50 101 87 87L71 41L69 28L83 61L97 55L78 14L61 7Z',
  ) +
  l(trim, 'M40 7L52 22V90M61 7L52 22M21 81Q50 90 79 81M31 39H69', 4) +
  (open ? p(cream, 'M40 7L44 39L32 83H68L56 39L60 7Z') + l(red, 'M42 8L52 18V82', 3) : '');
const folded = (c, h) =>
  b(c, 7, 73 - h, 86, h, 6) +
  b(cream, 12, 78 - h, 81, h - 10, 3) +
  p(red, `M7 ${73 - h}L28 ${54 - h}H92V${73 - h}Z`);
const hat =
  p(ink, 'M8 67Q10 23 50 19Q90 23 92 67Z') +
  b(red, 6, 56, 88, 21, 6) +
  l(gold, 'M10 60H90M10 71H90', 3);
const boots =
  p(oak, 'M8 10H44L38 64L61 73Q73 79 68 90H9Z') +
  b(dark, 5, 7, 41, 12, 3) +
  b(dark, 7, 84, 63, 9, 3);
const felt =
  p('#e4d4bd', 'M4 36L29 13L96 29V71L71 88L4 71Z') +
  p('#ad8772', 'M4 36L71 52L96 29V71L71 88L4 71Z') +
  rep(4, (i) => l(cream, 'M9 ' + (42 + 8 * i) + 'l58 14', 3));
const hide =
  p(tan, 'M28 4Q50 25 72 4L94 21Q73 51 96 79L73 96Q50 76 27 96L4 79Q27 51 6 21Z') +
  l(oak, 'M30 13Q50 29 70 13M14 26Q30 49 15 74M86 26Q70 49 85 74', 3);
const bar = (c, s) =>
  p(c, 'M2 57L20 30L70 17L96 45L85 72L31 87Z') +
  p(s, 'M2 57L31 87L39 61L20 30ZM31 87L85 72L96 45L39 61Z') +
  l(white, 'M33 31L65 23', 4);
const saddle =
  p(oak, 'M8 30Q17 19 26 33Q66 48 78 22Q91 13 95 36L87 61L57 62Q36 89 17 61Z') +
  l(gold, 'M12 30Q48 56 85 28') +
  l(dark, 'M44 46L49 88H67L55 47', 6);
const fire = b(oak, 6, 59, 88, 29, 12) + b(dark, 21, 64, 58, 24, 12) + u('fire', 50, 57, 62);
const roof = p(red, 'M4 43L50 10L96 43Z');
const house = b(tan, 15, 42, 70, 47) + roof + b(oak, 37, 56, 26, 33);
export const objects = {
  table:
    l(oak, 'M17 44V84M83 44V84M30 36V67M69 36V67', 8) +
    b(oak, 3, 35, 94, 12, 4) +
    p(tan, 'M3 36L20 17H80L97 36Z') +
    l(cream, 'M10 36H89', 2),
  letter: t('Ә', 50, 78, 82, green),
  shirt,
  collar: shirt + a(85, 7, 64, 20),
  sleeve: shirt + a(55, 70, 83, 42),
  pocket: shirt + b(cream, 53, 30, 18, 19, 3) + a(92, 45, 73, 41),
  'shirt-wet': shirt + u('sweat-droplets', 68, 58, 55),
  sundress:
    l(red, 'M32 37V8M68 37V8', 8) +
    p(red, 'M26 25H74L86 87Q50 97 14 87Z') +
    l(gold, 'M28 32H72M19 80Q50 90 81 80', 5) +
    u('blossom', 50, 55, 26),
  earrings: pair('ear-drop', 'ear-drop'),
  'ear-drop':
    l(oak, 'M30 23C30-2 64-2 50 32') +
    o(gold, 50, 46, 20) +
    o(sky, 50, 46, 12) +
    p(blue, 'M50 63Q18 91 50 96Q82 91 50 63Z'),
  'fur-coat':
    dress(oak, cream, false) + l('#f0c897', 'M32 11Q28 26 50 30Q72 26 68 11M20 85Q50 94 80 85', 12),
  boots: group('translate(2 2) scale(.86)', boots) + group('translate(31 9) scale(.9)', boots),
  'boot-top': boots + a(85, 24, 41, 31),
  heel: u('high-heeled-shoe') + a(46, 90, 27, 73),
  'wool-cap': hat + o(red, 50, 18, 11),
  headscarf:
    p(coral, 'M4 20Q50 10 96 20L50 89Z') +
    l(red, 'M14 27L50 79L86 27', 6) +
    u('blossom', 50, 41, 31),
  velvet: fabric('#993565', '#64274f'),
  silk: fabric('#99dadb', '#e7ffff'),
  cloth: fabric(blue, sky),
  wool: felt + u('yarn', 60, 48, 54),
  hide,
  lambskin: hide + u('ewe', 50, 52, 55),
  'thick-book': folded(oak, 37),
  'thin-book': folded(oak, 14),
  gold: bar('#ffde69', '#ef9525'),
  silver: bar('#c1d3df', '#879ead'),
  iron: bar('#8493a3', '#485363'),
  glue:
    b(sky, 25, 36, 50, 57, 10) +
    b(blue, 32, 28, 36, 12, 4) +
    p(coral, 'M40 28L47 4H53L60 28Z') +
    b(white, 25, 51, 50, 26) +
    t('КЛЕЙ', 50, 69, 15),
  eraser: rotate(
    -35,
    b(red, 7, 27, 86, 46, 7) +
      b(ink, 34, 27, 39, 46) +
      b(sky, 34, 27, 39, 35) +
      b(white, 41, 36, 25, 14),
  ),
  dictionary:
    b(green, 12, 8, 76, 86, 7) +
    b(cream, 18, 82, 70, 8, 3) +
    l(gold, 'M23 12V75', 3) +
    t('А–Я', 55, 53, 26, white),
  paper: u('page-facing-up'),
  poem: u('scroll') + u('feather', 75, 50, 50),
  prescription: u('clipboard') + b(white, 25, 29, 49, 51) + t('Rx', 50, 62, 27, red),
  poison: u('test-tube') + u('skull-and-crossbones', 65, 66, 50),
  tear: pair('page-facing-up', 'page-facing-up') + p(red, 'M48 13H60L46 44H60L35 86L45 52H34Z'),
  smartphone: u('mobile-phone'),
  puzzle: pair('puzzle-piece', 'puzzle-piece'),
  'seal-mark':
    b(oak, 12, 56, 76, 19, 5) +
    b(tan, 40, 18, 20, 45, 8) +
    o(oak, 50, 22, 18) +
    o(red, 50, 84, 39, 7) +
    o(cream, 50, 84, 27, 3),
  crack: u('rock') + l(dark, 'M43 14L57 36L42 47L59 57L45 87', 5),
  bowl,
  'empty-bowl': bowl + o(ink, 50, 35, 39, 8),
  china: bowl + u('blossom', 50, 60, 28),
  broth: bowl + o('#d9802c', 50, 37, 40, 9) + u('herb', 52, 36, 18),
  'sour-cream': bowl + o(white, 50, 35, 40, 12) + o(white, 48, 28, 23, 12),
  porridge: bowl + o(tan, 50, 34, 40, 16) + u('spoon', 68, 26, 48),
  full: bowl + o(coral, 50, 34, 41, 12),
  kumis: bowl + o(white, 50, 34, 42, 10),
  'milk-cow': u('cow', 42, 36, 81) + u('bucket', 62, 81, 39) + l(white, 'M60 55V70M65 55V68', 3),
  'milk-tea':
    u('teacup-without-handle', 38, 67, 65) +
    rotate(-33, u('glass-of-milk', 73, 24, 46), 73, 24) +
    l(white, 'M52 22Q40 22 42 57', 5),
  fork: rotate(28, l(ink, 'M50 10V88M34 10V34Q34 51 50 51Q66 51 66 34V10', 7)),
  sugar:
    u('bowl') +
    o(white, 50, 33, 38, 13) +
    rep(3, (i) => b('#f1fafc', 42 + i * 17, 65 - (i % 2) * 18, 16, 16, 3)),
  water:
    b(sky, 25, 16, 50, 75, 8) +
    b('#469cd1', 29, 40, 42, 47, 5) +
    l(white, 'M36 22V78', 5) +
    o('#5ec8ec', 50, 39, 21, 4),
  flour: u('bowl') + p(white, 'M7 35L46 12L90 35Q50 51 7 35') + u('wheat', 78, 37, 52),
  bortsoki:
    o(blue, 50, 62, 47, 24) +
    o(white, 50, 59, 44, 21) +
    rep(6, (i) =>
      rotate(
        i * 22 - 52,
        b('#bd581e', 12 + i * 11, 26 + (i % 2) * 22, 23, 25, 8) +
          b(gold, 13 + i * 11, 24 + (i % 2) * 22, 20, 18, 6),
        24 + i * 11,
        37 + (i % 2) * 22,
      ),
    ),
  fat: b('#bf7453', 8, 26, 84, 51, 7) + b('#ffdfcb', 8, 25, 84, 38, 7) + l(white, 'M12 44H88', 10),
  nutmeg:
    o(oak, 33, 46, 25, 32) +
    o(tan, 62, 59, 27, 33) +
    l(dark, 'M50 37Q83 40 56 54T66 79M42 54Q46 79 57 84M74 47L79 64', 4),
  gingerbread:
    o(oak, 50, 53, 44, 38) +
    o(tan, 50, 47, 42, 32) +
    l(white, 'M17 46Q50 3 82 46Q50 89 17 46') +
    u('white-flower', 50, 46, 27),
  feast:
    u('table', 50, 62, 82) +
    u('pot-of-food', 48, 28, 47) +
    u('bread', 78, 35, 31) +
    u('green-salad', 19, 35, 33),
  stuff:
    p('#dd8e78', 'M26 35Q27 46 12 61C-13 104 99 108 88 62L69 35Z') +
    o(oak, 48, 35, 22, 6) +
    u('cut-of-meat', 47, 19, 42) +
    a(86, 5, 70, 32),
  araka: u('amphora') + u('glass-of-milk', 76, 63, 47),
  'pot-fire': u('fire', 50, 71, 55) + u('pot-of-food', 50, 36, 77),
  'dry-meat':
    l(oak, 'M5 10H95M22 10V30M50 10V30M78 10V30') +
    rep(
      3,
      (i) =>
        b('#9e4034', 11 + 28 * i, 26, 22, 53 + (i % 2) * 11, 9) +
        l(coral, 'M' + (18 + i * 28) + ' 34v35', 3),
    ),

  felt,
  knitting: u('yarn') + l(ink, 'M73 40L93 8M57 37L74 5', 5),
  mittens: pair('mitten', 'mitten'),
  mitten:
    b(red, 24, 7, 48, 75, 23) +
    rotate(-30, b(coral, 62, 38, 21, 45, 11), 68, 60) +
    b(blue, 24, 71, 48, 18, 3) +
    u('snowflake', 47, 40, 28),
  'narrow-ribbon': rotate(-30, b(red, 46, 3, 8, 94, 4)),
  saddle,
  'saddle-bags': saddle + l(dark, 'M79 34V77Q92 91 92 69V37', 4) + a(89, 9, 83, 36),
  cage:
    b(ink, 10, 26, 80, 61, 6) +
    b(cream, 14, 30, 72, 52) +
    u('bird', 50, 57, 51) +
    rep(4, (i) => b(ink, 24 + 16 * i, 28, 5, 55)) +
    l(ink, 'M14 29Q50 -8 86 29'),
  'open-cage': u('cage') + b(cream, 36, 32, 49, 49) + p(ink, 'M86 29L98 21V79L86 85'),
  'leather-bag':
    p(oak, 'M28 8L72 8L64 25C99 79 90 94 50 94S1 79 36 25Z') +
    l(tan, 'M25 35H74M16 63Q45 80 82 63M71 41V83', 4),
  'needle-cloth': fabric(blue, sky) + u('sewing-needle', 48, 43, 78),
  'chest-box':
    b(oak, 6, 16, 88, 68, 11) +
    b(tan, 6, 16, 88, 27, 9) +
    l(dark, 'M7 43H93M19 18V82M81 18V82', 6) +
    b(gold, 40, 35, 20, 23, 4) +
    o(dark, 50, 45, 4),
  hem: u('dress') + a(93, 92, 69, 82),
  berze: dress('#aa354c', gold, true),
  terleg:
    dress(green, cream, false) +
    b(green, 40, 4, 20, 13, 3) +
    l(gold, 'M40 6H60M51 12V34L66 42', 3) +
    rep(6, (i) => o(gold, 57, 14 + i * 4, 1.7)),
  tassel: hat + l(red, 'M34 22Q50 2 66 22M50 14V47M44 19L37 42M56 19L62 42', 7) + a(85, 7, 63, 18),
  skirt:
    p(red, 'M27 18H73L94 78Q50 95 6 78Z') +
    b(oak, 26, 14, 48, 12, 4) +
    l(gold, 'M16 72Q50 84 84 72', 4),
  dressy: u('dress') + u('sparkles', 72, 26, 37),
  'worn-shoe': u('hiking-boot') + o(dark, 52, 66, 8) + l(cream, 'M23 31L38 44M24 43L36 32', 3),
  pattern:
    b(red, 3, 20, 94, 60, 8) +
    rep(3, (i) =>
      rotate(
        45,
        b(gold, 9 + 30 * i, 39, 22, 22) + b(green, 15 + 30 * i, 45, 10, 10),
        20 + i * 30,
        50,
      ),
    ),
  carpet: rotate(
    -23,
    u('pattern') + rep(7, (i) => l(tan, 'M3 ' + (26 + i * 8) + 'h-5M97 ' + (26 + i * 8) + 'h5', 3)),
  ),
  glass:
    p('#b7e5ef', 'M12 14H88V86H12Z') +
    l(blue, 'M12 14H88V86H12Z', 3) +
    l(white, 'M24 54L50 25M27 77L73 26M57 73L79 48', 5),
  fade:
    u('sun', 50, 18, 35) +
    u('red-paint', 24, 64, 52) +
    a(43, 64, 61, 64) +
    o('#f7baa9', 79, 64, 17),
  dombra: rotate(
    30,
    p(oak, 'M45 42H55L78 88Q50 102 22 88Z') +
      p(gold, 'M46 46H54L74 86Q50 97 26 86Z') +
      b(oak, 45, 3, 10, 64, 3) +
      l(dark, 'M42 8H56M42 15H56M42 80H58', 3) +
      o(dark, 50, 65, 6) +
      l(cream, 'M47 6V80M53 6V80', 1.6),
  ),
  'steering-wheel':
    o(ink, 50, 50, 44) +
    o(sky, 50, 50, 36) +
    l(ink, 'M13 44L50 50L87 44M50 50V88', 8) +
    o(ink, 50, 50, 15),
  chess:
    b(ink, 10, 10, 80, 80) +
    rep(32, (i) =>
      b(
        cream,
        10 + 10 * ((i % 4) * 2 + (Math.floor(i / 4) % 2)),
        10 + 10 * Math.floor(i / 4),
        10,
        10,
      ),
    ) +
    u('chess-pawn', 50, 50, 78),
  stick: rotate(40, b(oak, 46, 5, 8, 90, 4)),
  lasso: l(tan, 'M46 64C0 90 -7 2 48 10S72 82 46 64L95 92', 7) + o(oak, 47, 63, 7),
  braid: rep(7, (i) =>
    rotate(i % 2 ? -40 : 40, b(i % 2 ? oak : tan, 28, 8 + 11 * i, 44, 15, 7), 50, 15 + 11 * i),
  ),
  spindle: rotate(
    20,
    b(oak, 47, 9, 6, 83) +
      o(tan, 50, 75, 26, 7) +
      p(cream, 'M50 17L63 70H37Z') +
      rep(5, (i) => l(tan, 'M40 ' + (42 + i * 6) + 'l20 -3', 2)),
  ),
  pipe: l(ink, 'M12 73H63V22H89', 25) + l('#95adbd', 'M12 70H60V19H89', 13) + o(ink, 12, 73, 9, 17),
  oar: rotate(34, b(oak, 46, 6, 8, 79, 4) + b(tan, 38, 53, 24, 43, 8)),
  scythe: l(oak, 'M63 5L41 95M56 30L80 34', 6) + p(ink, 'M40 77Q93 75 97 40Q96 88 38 94Z'),
  spade: rotate(
    32,
    l(oak, 'M50 71V24M50 28Q33 28 36 9H64Q67 28 50 28', 6) +
      p(ink, 'M28 54H72Q78 84 50 95Q22 84 28 54Z'),
  ),
  matchstick: rotate(35, l(tan, 'M50 19V90', 7) + o(red, 50, 16, 7, 11)),
  wick:
    b(gold, 27, 45, 46, 49, 6) +
    l(dark, 'M50 46V19', 5) +
    u('fire', 50, 17, 34) +
    a(88, 31, 53, 38),
  house,
  'house-base': house + l(red, 'M13 85H87', 9) + a(83, 48, 69, 78),
  barn:
    house + b(red, 14, 41, 72, 49) + b(oak, 28, 48, 44, 42) + l(cream, 'M28 48L72 90M28 90L72 48'),
  warehouse:
    house + b('#9db0b9', 12, 40, 76, 51) + u('package', 38, 70, 42) + u('package', 72, 70, 42),
  yurt:
    b(cream, 6, 38, 88, 48, 6) +
    p(tan, 'M5 38Q50 -6 95 38Z') +
    l(oak, 'M8 41H92M10 55H90M9 78H91M39 18H61', 5) +
    b(red, 38, 44, 24, 42) +
    b(gold, 42, 49, 16, 31),
  village:
    u('house-with-garden', 31, 37, 56) + u('house', 66, 61, 73) + u('deciduous-tree', 18, 70, 40),
  khurul:
    b(white, 17, 52, 66, 38) +
    b(red, 40, 59, 20, 31) +
    rep(2, (i) => b(gold, 22 + i * 46, 64, 10, 17)) +
    p(red, 'M2 42Q22 51 50 26Q78 51 98 42L85 56H15Z') +
    p(gold, 'M14 19Q33 29 50 8Q67 29 86 19L73 33H27Z') +
    u('wheel-of-dharma', 50, 40, 21) +
    b(oak, 9, 88, 82, 6),
  palace: u('khurul', 21, 54, 43) + u('khurul', 79, 54, 43) + u('khurul', 50, 52, 93),
  market:
    p(red, 'M17 11H83L97 37H3Z') +
    rep(5, (i) => b(i % 2 ? white : red, 3 + i * 19, 28, 19, 19, 9)) +
    l(oak, 'M13 46V88M87 46V88', 7) +
    b(tan, 6, 69, 88, 21) +
    u('red-apple', 39, 57, 32) +
    u('pear', 65, 57, 32),
  fence: rep(5, (i) => b(tan, 5 + i * 19, 15, 14, 72, 7)) + l(oak, 'M4 35H96M4 70H96', 6),
  canopy: l(oak, 'M17 42V90M83 42V90', 6) + roof,
  well:
    u('canopy') +
    b('#7f9497', 17, 62, 66, 29, 6) +
    o(ink, 50, 65, 33, 8) +
    l(tan, 'M50 38V65') +
    u('bucket', 50, 61, 25),
  'open-door':
    b(oak, 26, 10, 52, 78) +
    b(ink, 32, 15, 40, 73) +
    p(tan, 'M26 10L6 2V95L26 88Z') +
    o(gold, 12, 50, 4),
  net:
    u('bed') +
    p('#bbdeee', 'M50 3L6 84H94Z') +
    rep(5, (i) => l(blue, 'M50 3L' + (6 + 22 * i) + ' 84', 2)) +
    rep(5, (i) => l(white, 'M' + (45 - 7 * i) + ' ' + (21 + i * 12) + 'h' + (12 + i * 14), 2)),
  dung: b(oak, 13, 39, 74, 40, 9) + l(tan, 'M24 48L31 52M44 64L57 49M60 71L68 62M25 63L31 71', 4),
  'thick-dung':
    u('ewe', 50, 25, 48) +
    b(oak, 8, 51, 84, 38, 4) +
    rep(4, (i) => l(tan, 'M13 ' + (56 + 8 * i) + 'h72', 2)),
  'thin-dung': u('ewe', 50, 25, 48) + b(oak, 8, 51, 84, 12, 4) + l(tan, 'M13 56H85', 2),
  'dung-cake':
    o(oak, 50, 59, 44, 25) +
    o(tan, 50, 52, 44, 24) +
    l(oak, 'M20 52L31 48M44 64L51 54M61 42L74 51', 4),
  clay:
    o('#b95832', 49, 62, 43, 22) +
    o('#dc8154', 41, 47, 28, 19) +
    l('#faac81', 'M22 48Q24 35 46 35', 4),
  trowel: rotate(45, b(oak, 45, 62, 10, 29, 4) + p('#7f9298', 'M48 5L24 63H76Z')),
  hearth: fire,
  'pit-fire': o(tan, 50, 68, 49, 21) + o(oak, 50, 64, 36, 15) + u('fire', 50, 42, 62),
  stove:
    b('#bc603d', 9, 34, 82, 54, 7) +
    b(ink, 56, 7, 19, 30) +
    b(dark, 27, 46, 46, 42, 19) +
    u('fire', 50, 67, 40),
  coal: o(ink, 31, 60, 25, 20) + o('#202233', 65, 57, 27, 25) + o('#495563', 38, 39, 21, 17),
  embers: u('coal') + l(coral, 'M33 25L40 40L32 51M55 38L68 52L67 71M27 58L36 64', 5),
};
