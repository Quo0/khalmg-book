// Все рисунки занимают 100 × 100 единиц. На карточке 180 × 100.
export const ink = '#293e51',
  red = '#d94e39',
  coral = '#ff8b57',
  gold = '#ffbd48',
  sky = '#89dcf3',
  blue = '#337fc2',
  green = '#147c70',
  mint = '#68bc85',
  tan = '#d99254',
  oak = '#884737',
  dark = '#542f32',
  skin = '#ffbf89',
  white = '#fffdf7',
  cream = '#ffe5ad';
export const path = (fill, d) => '<path fill="' + fill + '" d="' + d + '"/>';
export const line = (stroke, d, w = 4) =>
  '<path fill="none" stroke="' +
  stroke +
  '" stroke-linecap="round" stroke-linejoin="round" stroke-width="' +
  w +
  '" d="' +
  d +
  '"/>';
export const box = (f, x, y, w, h, r = 0) =>
  `<rect fill="${f}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
export const oval = (f, x, y, rx, ry = rx) =>
  `<ellipse fill="${f}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
export const label = (s, x, y, sz = 20, fill = ink) =>
  `<text fill="${fill}" x="${x}" y="${y}" font-family="Arial,sans-serif" font-weight="700" font-size="${sz}" text-anchor="middle">${s}</text>`;
export const group = (tr, s) => '<g transform="' + tr + '">' + s + '</g>';
export const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
export const rotate = (a, s, x = 50, y = 50) => group(`rotate(${a} ${x} ${y})`, s);
export const mirror = (s) => group('translate(100) scale(-1 1)', s);
export const use = (id, x = 50, y = 50, size = 100) =>
  `<use href="#art-${id}" transform="translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})"/>`;
export const arrow = (x, y, u, v, c = red, w = 5) =>
  group(
    `translate(${x} ${y}) rotate(${Math.round((Math.atan2(v - y, u - x) * 180) / Math.PI)})`,
    line(c, `M0 0H${Math.round(Math.hypot(u - x, v - y)) - 5}`, w) +
      group('translate(' + Math.round(Math.hypot(u - x, v - y)) + ')', path(c, 'M1 0L-12 -9V9Z')),
  );
export const spot = (x, y, r = 6) => oval(white, x, y, r + 3) + oval(red, x, y, r);
export const pair = (a, b) => use(a, 25, 52, 54) + use(b, 75, 52, 54);
