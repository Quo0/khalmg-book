import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import deployment from '../functions/region.json' with { type: 'json' };
const { region } = deployment;
const digest = (data) => createHash('sha256').update(data).digest('hex');
const readJson = async (file) => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
export function selectOne(items, number) {
  if (!number || !/^[0-9a-f-]{8,36}$/.test(number)) throw Error('Укажите номер замечания.');
  const matches = items.filter((item) => item.id.startsWith(number));
  if (matches.length !== 1) throw Error('Номер не найден или неоднозначен.');
  return matches[0];
}
export async function localVersion(card, directory = 'content/pkkya-1/') {
  try {
    return await fingerprint(card, directory);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}
async function fingerprint(card, directory) {
  const m = /^p1-([1-9]|1\d|2[0-5])-(extra-)?([1-9]\d?)$/.exec(card.id);
  if (!m || card.edition !== 'pkkya-1') return null;
  const scene = (await readJson(directory + 'scenes.json'))[card.id];
  if (!scene) return null;
  const deck = await readJson(directory + m[1].padStart(2, '0') + (m[2] ? '-extra' : '') + '.json');
  const [word, ipa, , translation] = deck[Number(m[3]) - 1];
  const data = {
    edition: card.edition,
    id: card.id,
    lesson: +m[1],
    page: card.page,
    word,
    translation,
    ipa,
    keys: scene.keys,
    caption: scene.caption ?? '',
  };
  const frames = await Promise.all(
    scene.keys.map(
      async (key) =>
        'data:image/webp;base64,' +
        (await readFile(directory + 'photos/' + key + '.webp')).toString('base64'),
    ),
  );
  return digest(JSON.stringify([data, scene, frames]));
}
async function main() {
  const [, , action, number] = process.argv;
  if (!['list', 'show', 'pull'].includes(action) || process.stdin.isTTY)
    throw Error(
      'Передайте код через стандартный ввод. Команды — list, show <номер>, pull <номер>.',
    );
  let input = '';
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 256) throw Error('Проверьте код.');
  }
  const [, project, token] = /^([a-z0-9-]+)\.([a-f0-9]{64})$/.exec(input.trim()) ?? [];
  if (!token) throw Error('Неверный формат кода.');
  const demo = project === 'demo-khalmg';
  if (!demo && project !== (await readJson('.local/firebase-web.json')).projectId)
    throw Error('Проект не совпадает с локальной конфигурацией.');
  const url =
    (demo
      ? 'http://127.0.0.1:5001/' + project + '/' + region
      : 'https://' + region + '-' + project + '.cloudfunctions.net') + '/cardReviewExport';
  const call = async (data) => {
    const r = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: { ...data, token } }),
    });
    if (!r.ok) throw Error('Проверьте срок и область доступа к замечаниям.');
    return (await r.json()).result;
  };
  const list = await call({ action: 'list' });
  if (action === 'list') return console.log(JSON.stringify(list, null, 2));
  const { id } = selectOne(list, number);
  const item = await call({ action: 'show', id });
  if (action === 'show') return console.log(JSON.stringify(item, null, 2));
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('Проверьте номер.');
  const root = join('.local', 'card-review', id);
  await mkdir(root, { recursive: true, mode: 0o700 });
  const matches = (await localVersion(item.card)) === item.card.version;
  for (const f of item.files) {
    const chunks = [];
    let offset = 0;
    if (!/^[a-f0-9-]{36}$/.test(f.id)) throw Error('Проверьте идентификатор файла.');
    while (offset < f.size) {
      const bytes = Buffer.from(await call({ action: 'file', id, file: f.id, offset }), 'base64');
      if (!bytes.length) throw Error('Загрузка прервана.');
      chunks.push(bytes);
      offset += bytes.length;
    }
    const bytes = Buffer.concat(chunks);
    if (offset !== f.size || digest(bytes) !== f.sha256)
      throw Error('Контрольная сумма вложения не совпадает.');
    await writeFile(join(root, f.id), bytes, { mode: 0o600 });
  }
  await writeFile(join(root, 'manifest.json'), JSON.stringify({ ...item, matches }, null, 2), {
    mode: 0o600,
  });
  await writeFile(
    join(root, 'version.txt'),
    'Версия обращения ' +
      item.version +
      ' · ' +
      (matches
        ? 'Версия проверена'
        : 'Версия отличается или недоступна. Уточните исходник до изменения.') +
      '\n',
    { mode: 0o600 },
  );
  const report = [
    '# Замечание № ' + id,
    '',
    'Состояние последней проверки см. в version.txt.',
    '',
    '- Изменения',
    '- Коммит',
    '- Проверки',
    '- Осталось уточнить',
    '',
  ].join('\n');
  await writeFile(join(root, 'report.md'), report, { flag: 'wx', mode: 0o600 }).catch((e) => {
    if (e.code !== 'EEXIST') throw e;
  });
  console.log(JSON.stringify({ id, root, matches }));
}
if (import.meta.main)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
