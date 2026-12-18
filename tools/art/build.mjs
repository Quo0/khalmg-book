import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import fluent from '@iconify-json/fluent-emoji-flat/icons.json' with { type: 'json' };
import { arrow, box, green, group, label, oval, path, red, use, white } from './shapes.mjs';
import { objects } from './objects.mjs';
import { nature } from './nature.mjs';
import { people } from './people.mjs';
import { buildPhotos } from './photos.mjs';
import { diagrams } from './diagrams.mjs';

const read = (file) => fs.readFileSync(file, 'utf8').trim().replaceAll('\r', '');
const custom = { ...objects, ...nature, ...people, ...diagrams };
const defs = new Map();
const base = 'content/pkkya-1/';
const card = (id, body) => '<g id="' + id + '">' + body + '</g>';

// В исходных SVG встречаются одинаковые id масок и контуров.
function fluentDrawing(name) {
  const icon = fluent.icons[name];
  assert(icon, 'Нет рисунка ' + name);
  const side = Math.max(icon.height ?? fluent.height, icon.width ?? fluent.width);
  const local = icon.body.replaceAll(/(id="|href="#|url\(#)([^")]+)/g, '$1' + name + '-$2');
  return group('scale(' + 100 / side + ')', local);
}

// Вложенные рисунки включаются в SVG по одному разу, только если они нужны в карточках.
function include(body, parents = []) {
  for (const [, name] of body.matchAll(/href="#art-([^"]+)"/g)) {
    if (defs.has(name)) continue;
    assert(!parents.includes(name), 'Цикл ' + name);
    const svg = custom[name] ?? fluentDrawing(name);
    include(svg, [...parents, name]);
    defs.set(name, card('art-' + name, svg));
  }
}
function speech(text) {
  assert.match(text, /^:[^<>&]+$/u);
  const words = text.slice(1).replaceAll('_', ' ');
  const size = Math.min(23, Math.floor(142 / words.length));
  return (
    box(green, 72, 8, 105, 46, 16) +
    path(green, 'M89 47L75 66L113 47') +
    label(words, 124, 31 + size / 3, size, white)
  );
}
function scene(spec) {
  const tokens = spec.split(' ');
  const say = tokens.at(-1).startsWith(':') ? speech(tokens.pop()) : '';
  const op = tokens[1];
  const sign = ['+', '=', '≠', '>', '↔'].includes(op);
  if (sign) tokens.splice(1, 1);
  assert(tokens.length >= 1 && tokens.length <= 3 && (!sign || tokens.length === 2), spec);
  const width = say ? 78 : 172;
  const step = width / tokens.length;
  const diameter = Math.min(89, step + (sign ? -15 : 2));
  const drawings = tokens
    .map((token, i) => {
      const marked = token.startsWith('*');
      const small = token.includes('.');
      const x = 4 + step * (i + 0.5) + (sign ? (i ? 5 : -5) : 0);
      const size = Math.round(diameter * (small ? 0.53 : 1) * (marked ? 0.86 : 1));
      const y = 50 + Math.round((diameter - size) * 0.42) + (say ? 9 : 0);
      const name = token.replace(/^[*.]+/, '');
      assert.match(name, /^[a-z0-9-]+$/);
      return use(name, x, y, size) + (marked ? arrow(x, 6, x, Math.max(20, y - size * 0.41)) : '');
    })
    .join('');
  const between = op === '>' ? arrow(77, 50, 103, 50) : sign ? label(op, 90, 60, 30, red) : '';
  return drawings + between + say;
}
const entries = [];
const captions = [];
for (const lesson of [...Array.from({ length: 25 }, (_, i) => i + 1), '21-extra']) {
  const n = String(lesson).padStart(2, '0');
  const deck = JSON.parse(read(base + n + '.json'));
  const specs = read(base + 'art/' + n + '.tsv').split('\n');
  assert.equal(specs.length, deck.length, 'Урок ' + lesson);
  for (const [j, row] of deck.entries()) {
    const id = 'p1-' + lesson + '-' + (j + 1);
    const [word, translation, spec, ...extra] = specs[j].split('\t');
    assert.deepEqual(
      [word, translation, ...extra],
      [row[0], row[3]],
      id + ' · проверьте соответствие рисунка переводу',
    );
    assert(spec, id + ' · отсутствует сцена');
    const body = scene(spec);
    include(body);
    captions.push({ lesson, id, word, translation });
    const backdrop = spec === 'steppe' || spec === 'saiga' ? '' : '<use href="#paper"/>';
    entries.push(card(id, backdrop + body));
  }
}
const paper =
  path('#fff0d6', 'M6 57C6 20 47 5 88 4C143 1 173 24 174 53C178 89 130 98 86 97C46 97 5 91 6 57Z') +
  oval('#e7cda7', 90, 89, 55, 5);
const license = read('tools/art/LICENSE-Fluent.txt');
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg"><!-- Fluent Emoji Flat · https://github.com/microsoft/fluentui-emoji\n' +
  license +
  ' --><defs>' +
  card('paper', paper) +
  [...defs.values(), ...entries].join('\n') +
  '</defs></svg>';
const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
assert.equal(new Set(ids).size, ids.length, 'Повтор id в иллюстрациях');
const targets = new Set(ids);
for (const [, target] of svg.matchAll(/(?:href="#|url\(#)([^")]+)/g))
  assert(targets.has(target), 'Нет элемента ' + target);
assert(!/href="(?!#|data:image\/webp;base64,)/.test(svg), 'Внешняя ссылка в иллюстрации');
const packed = gzipSync(svg).length;
assert(
  Buffer.byteLength(svg) < 1.5 * 1024 * 1024 && packed < 512 * 1024,
  'Проверьте размер иллюстраций',
);
const file = 'public/cards.svg';
if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== svg) fs.writeFileSync(file, svg);
console.log(
  entries.length +
    ' иллюстраций, ' +
    defs.size +
    ' элементов, ' +
    Buffer.byteLength(svg) +
    ' Б, gzip ' +
    packed +
    ' Б',
);

buildPhotos(captions);

if (process.argv.includes('--preview')) {
  const { preview } = await import('./preview.mjs');
  preview(svg, captions);
}
