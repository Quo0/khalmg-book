import {
  ink,
  red,
  coral,
  gold,
  blue,
  green,
  tan,
  oak,
  dark,
  skin,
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
const boy = 'boy-light',
  girl = 'girl-light',
  man = 'man-light',
  woman = 'woman-light',
  me = 'person-light',
  elder = 'old-man-light';
const face = u(me);
const legs = l(ink, 'M43 57L40 89M57 57L60 89', 12);
const torso =
  b(blue, 32, 28, 36, 33, 12) +
  o(skin, 50, 16, 13) +
  p(oak, 'M37 18Q35 1 50 2Q65 1 63 18L56 11L43 14Z');
const body = legs + torso + l(skin, 'M35 32L24 57M65 32L76 57', 9);
const depth = (y, subject = 'body') =>
  u(subject) +
  '<g opacity=".72">' +
  b('#62c2ec', 5, y, 90, 96 - y, 3) +
  '</g>' +
  l(blue, 'M5 ' + y + 'q12 -4 22 0t22 0t22 0t22 0', 3) +
  (y < 25 ? a(-8, y + 1, 21, y + 1) : a(5, y - 17, 21, y - 2));
const grandson = (parent) =>
  l(green, 'M22 24L48 50L78 78', 4) +
  u(elder, 20, 20, 39) +
  u(parent, 48, 50, 43) +
  u(boy, 79, 79, 39) +
  a(91, 33, 83, 60);
const group3 = (a, b, c) => u(a, 21, 50, 39) + u(c, 79, 50, 39) + u(b, 50, 55, 49);
const family = pair(man, woman) + u(girl, 48, 76, 41);
const kin = (parent, relative) =>
  l(ink, 'M22 51H76M22 50V71') +
  u(parent, 24, 24, 45) +
  u(relative, 76, 24, 46) +
  u('child-light', 22, 77, 41) +
  a(78, 83, 78, 50);
const bride = pair('man-in-tuxedo-light', 'woman-with-veil-light') + a(74, 5, 74, 28);
const monk =
  o(tan, 50, 30, 22) +
  o(skin, 50, 34, 21) +
  o(ink, 42, 32, 2) +
  o(ink, 58, 32, 2) +
  l(oak, 'M44 42Q50 48 56 42', 2) +
  p('#aa3542', 'M12 88Q15 54 42 51L50 57L61 51Q84 55 88 88Z') +
  p(gold, 'M23 60L36 51L81 88H61Z');
const bubble = (who, s) =>
  u(who, 43, 64, 69) +
  b(green, 39, 4, 58, 32, 9) +
  p(green, 'M53 28V46L67 28Z') +
  t(s, 68, 28, 22, white);
const hands = (s) => u('palms-up-together-light', 50, 70, 65) + u(s, 50, 28, 53);
const standing = 'person-standing-light';
const voice = l(blue, 'M68 40Q79 50 68 60M77 31Q96 50 77 69', 6);

const eyes = l(ink, 'M18 53Q30 44 43 53M57 53Q70 44 82 53', 5);
const bed = b(oak, 6, 66, 88, 9, 3) + l(dark, 'M8 57V88M92 68V88', 5);
const head = o(skin, 28, 41, 12);
const reclined = head + l(blue, 'M34 57L69 59L84 47', 10) + l(ink, 'M42 59L86 60', 8);
const covered = bed + head + p(blue, 'M41 47Q57 37 94 49V72H39Z') + o(white, 22, 59, 18, 6);
export const people = {
  adult: u(man),
  group: group3(woman, man, boy),
  family,
  friends: pair(boy, girl),
  twins: pair(girl, girl),
  'family-tree':
    l(oak, 'M50 25V52M18 68V50H82V68') +
    u(elder, 50, 24, 45) +
    u(man, 19, 73, 43) +
    u(woman, 81, 73, 43),
  maternal: kin(woman, 'older-person-light'),
  'uncle-dad': kin(man, man),
  'aunt-dad': kin(man, woman),
  'uncle-mom': kin(woman, man),
  'grandson-girl': grandson(woman),
  'grandson-boy': grandson(man),
  bride,
  'senior-bride': bride + t('1', 22, 22, 23, red),
  matchmaker: group3('man-in-tuxedo-light', elder, 'woman-with-veil-light') + a(50, 5, 50, 32),
  'join-family': u('family', 29, 41, 61) + u('family', 74, 42, 53) + u('ring', 52, 72, 48),
  'speaker-me': bubble(me, 'Я'),
  'speaker-us': bubble('group', 'Мы'),
  'speaker-you': bubble(boy, 'Ты'),
  'polite-you': bubble(elder, 'Вы'),
  'plural-you': bubble('group', 'вы'),
  'they-near': bubble('group', 'они'),
  'they-far':
    u('group', 73, 27, 51) + u('backhand-index-pointing-right', 25, 71, 48) + t('они', 71, 76, 22),
  ancestor: u('family-tree') + a(9, 8, 32, 20),
  leader: u('group', 50, 72, 52) + u(man, 50, 27, 48) + a(5, 16, 27, 21),
  badge:
    b(red, 7, 17, 86, 66, 8) +
    b(white, 11, 38, 78, 40, 4) +
    t('Имя', 50, 33, 14, white) +
    t('Аня', 50, 67, 28),
  shopkeeper: u('market', 50, 54, 93) + u(woman, 50, 40, 55),
  'person-technologist-light': u('technologist-light'),
  monk,
  buddha:
    o(gold, 50, 38, 35) +
    o(oak, 50, 11, 10) +
    o(dark, 50, 30, 22) +
    o(tan, 50, 36, 18) +
    l(dark, 'M39 36h5M55 36h5M46 45h8', 2) +
    o(coral, 50, 68, 25, 20) +
    o(tan, 50, 81, 41, 9) +
    l(gold, 'M36 55L63 79', 6) +
    o(cream, 50, 70, 12, 4),
  khan:
    u('man-beard-light', 50, 59, 82) +
    p(red, 'M14 37Q50 -17 86 37Z') +
    b(ink, 14, 28, 72, 12, 4) +
    o(gold, 50, 10, 7) +
    o(gold, 50, 33, 6),
  head: face,
  body,
  back: body + o(oak, 50, 17, 14) + spot(50, 41),
  shoulder: body + spot(66, 33) + a(89, 9, 71, 28),
  'shoulder-blade': body + o(oak, 50, 17, 14) + p(cream, 'M53 34L64 32L56 49Z') + a(91, 44, 65, 41),
  throat: body + spot(50, 28, 5) + a(88, 22, 60, 26),
  neck: body + spot(41, 27, 4) + a(8, 21, 33, 24),
  chest: body + spot(50, 37),
  knee: body + u('high-voltage', 38, 73, 28) + a(10, 55, 32, 68),
  liver: body + p('#a83742', 'M34 46Q50 41 66 44L54 50L35 56Z') + a(9, 39, 34, 47),
  rib: body + rep(4, (i) => l(cream, 'M36 ' + (35 + i * 5) + 'q14 -4 28 0', 3)) + a(93, 39, 66, 40),
  'waist-water': depth(52),
  'knee-water': depth(72),
  'ankle-water': depth(85),
  'belly-water': depth(45),
  'hoof-water': depth(83, 'horse'),
  'crown-water': depth(8),
  'claw-water': depth(85, 'cat'),
  'shoulder-water': depth(33),
  undressed:
    body +
    b(skin, 33, 29, 34, 22, 6) +
    b(blue, 31, 50, 38, 13, 4) +
    u('shirt', 81, 68, 40) +
    a(63, 5, 91, 32),
  plump: body + o(blue, 50, 51, 28, 22),
  'wide-ears': o(skin, 16, 54, 15, 20) + o(skin, 84, 54, 15, 20) + u(me, 50, 50, 83),
  'wide-nose':
    p(tan, 'M37 18Q50 2 63 18L72 50C111 59 95 89 60 81Q50 88 40 81C5 89 -11 59 28 50Z') +
    o(oak, 25, 72, 12, 6) +
    o(oak, 75, 72, 12, 6) +
    o(skin, 50, 60, 15, 12),
  cheek: face + spot(25, 65),
  forehead: face + spot(50, 36),
  eyelid: u('eye') + l(oak, 'M16 33Q50 0 84 33') + a(80, 4, 65, 21),
  eyebrow: face + l(oak, 'M22 45Q30 39 40 44', 5) + a(6, 23, 23, 39),
  'eyes-closed': o(skin, 50, 50, 42) + rotate(180, eyes) + l(oak, 'M40 69Q50 75 60 69', 3),
  'thick-hair': u('woman-curly-hair-light') + a(90, 5, 72, 24),
  'open-mouth': u('face-with-open-mouth') + a(6, 90, 41, 74),
  boil:
    o(skin, 50, 50, 43) + o('#f17560', 50, 50, 22) + o('#c8474a', 50, 50, 13) + o(cream, 50, 50, 6),
  rash:
    o(skin, 50, 50, 43) +
    rep(
      3,
      (i) =>
        o('#e87762', 32 + 19 * i, i % 2 ? 34 : 61, 15) +
        o('#ffb384', 32 + 19 * i, i % 2 ? 34 : 61, 10),
    ),
  cough: u('face-exhaling') + voice,
  rinse: face + u('sweat-droplets', 48, 71, 31) + u('water', 84, 73, 34),
  conversation: pair('speaking-head', 'speech-balloon') + u('speech-balloon', 30, 19, 37),
  whistle: u('kissing-face', 37, 51, 66) + voice + u('musical-note', 76, 21, 34),
  'happy-sad': pair('grinning-face', 'crying-face'),
  heart: u('red-heart'),
  'hand-heart': hands('red-heart'),
  help: u('person-climbing-light', 39, 61, 72) + u('leftwards-hand-light', 69, 20, 50),
  'good-deed': hands('red-heart') + u('check-mark', 83, 22, 32),
  'guest-arrives':
    u('open-door', 25, 51, 60) + u('person-walking-light', 70, 58, 68) + u('bouquet', 63, 46, 34),
  'backhand-index-pointing-right': mirror(u('backhand-index-pointing-left-light')),
  'runner-medal': u('man-running-facing-right-light', 41, 53, 92) + u('sports-medal', 80, 30, 39),
  give: u('palm-up-hand-light', 36, 63, 69) + u('red-apple', 39, 38, 41) + a(62, 42, 94, 42),
  take: u('palm-up-hand-light', 36, 63, 69) + u('red-apple', 39, 38, 41) + a(93, 42, 61, 42),
  'give-food': hands('bread'),
  'give-heart': hands('red-heart'),
  'give-coin': hands('coin'),
  eat: u('mouth', 44, 45, 73) + u('spoon', 68, 67, 63),
  'no-food': u('fork-and-knife-with-plate') + l(red, 'M17 16L84 84', 9),
  bite: u('mouth', 46, 37, 77) + u('red-apple', 51, 65, 62),
  drink: u('face-savoring-food', 41, 43, 76) + rotate(-30, u('water', 64, 69, 55), 64, 69),
  grip: u('stick') + u('raised-fist-light', 50, 50, 72),
  steal:
    u('purse', 33, 69, 55) +
    u('coin', 46, 38, 31) +
    u('pinching-hand', 73, 22, 50) +
    a(15, 48, 15, 11),
  lie: bed + reclined,
  cover: covered,
  hammock: reclined + l(oak, 'M4 23Q44 111 96 23', 7),
  sit:
    o(skin, 40, 20, 12) +
    l(blue, 'M40 37V61', 18) +
    l(ink, 'M40 61H72V89', 11) +
    l(oak, 'M25 25V70H54V91M25 70V91', 6),
  stretch: legs + torso + l(skin, 'M35 34L17 6M65 34L83 6', 9),
  prostrate:
    o(skin, 26, 63, 13) +
    l(blue, 'M39 60L70 43', 15) +
    l(ink, 'M70 45L61 73H91', 10) +
    l(skin, 'M49 61L39 79H8', 6),
  jump:
    u('person-running-facing-right-light', 50, 40, 77) +
    o('#ac8661', 50, 90, 26, 4) +
    a(17, 69, 17, 29),
  dive: u('waves', 50, 79, 60) + rotate(124, u(standing, 54, 30, 73), 54, 30) + a(30, 34, 16, 62),
  throw: u('person-playing-handball', 37, 50, 81) + u('baseball', 85, 22, 28) + a(42, 14, 67, 20),
  pull: l(oak, 'M9 62H97', 6) + u('closed-fist', 46, 53, 64) + a(63, 14, 14, 14),
  'closed-fist': u('raised-fist-light'),
  release: u('palm-up-hand', 43, 74, 53) + u('balloon', 48, 32, 57) + a(83, 57, 83, 17),
  put: u('package', 50, 35, 54) + a(85, 30, 85, 76) + l(oak, 'M10 80H90', 6),
  'hide-behind': u(boy, 63, 48, 54) + u('deciduous-tree', 36, 50, 90),
  opponents: pair('right-facing-fist', 'left-facing-fist'),
};
