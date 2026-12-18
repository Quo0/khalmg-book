import assert from 'node:assert/strict';
import fs from 'node:fs';
import photos from '../../content/pkkya-1/photos.json' with { type: 'json' };
import scenes from '../../content/pkkya-1/scenes.json' with { type: 'json' };

// Один пакет на букву. Service Worker сохраняет их вместе с приложением
// без сотен отдельных запросов и без повторов для составных сцен.
export function buildPhotos(cards) {
  const keys = new Set();
  assert.deepEqual(new Set(Object.keys(scenes)), new Set(cards.map(({ id }) => id)));
  for (const [id, scene] of Object.entries(scenes)) {
    const { keys: frames, caption = '', op = '', level, point, layer } = scene;
    assert.match(op, /^[!?~+=>]?$/);
    assert.equal(frames.length, op === '~' ? 3 : op ? 2 : 1, id);
    assert(!/[\[\]]/.test(caption.replace(/\[[^\[\]]+\]/g, '')), id);
    assert(!point || point.length === 4, id);
    for (const n of [level, layer, ...(point ?? [])])
      if (n !== undefined) assert(n > 0 && n <= 100, id);
    for (const key of frames) keys.add(key);
  }
  assert.deepEqual(keys, new Set(Object.keys(photos)));
  const packs = new Map();
  let total = 0;
  for (const [key, photo] of Object.entries(photos)) {
    assert.match(key, /^[a-z]\d+$/);
    assert(photo.credit && photo.license && photo.name, key);
    assert(photo.page.startsWith('https://commons.wikimedia.org/wiki/File:'), key);
    assert(photo.link.startsWith('https://creativecommons.org/'), key);
    assert(photo.pos === 'f' || (+photo.pos >= 0 && +photo.pos <= 100), key);
    const bytes = fs.readFileSync('content/pkkya-1/photos/' + key + '.webp');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', key);
    assert(bytes.length <= 27000, key + ' · проверьте размер фото');
    total += bytes.length;
    const prefix = key[0];
    if (!packs.has(prefix)) packs.set(prefix, {});
    packs.get(prefix)[key] = {
      ...photo,
      src: 'data:image/webp;base64,' + bytes.toString('base64'),
    };
  }
  const folder = 'public/card-photos/';
  fs.mkdirSync(folder, { recursive: true });
  for (const [prefix, pack] of packs) {
    const file = folder + prefix + '.json';
    const data = JSON.stringify(pack);
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== data)
      fs.writeFileSync(file, data);
  }
  console.log(keys.size + ' фото, ' + total + ' Б, пакетов для PWA — ' + packs.size);
}
