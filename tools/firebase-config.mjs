import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const source = '.local/firebase-web.json';

export function cloudConfig(web, projectId) {
  if (web?.type === 'service_account' || web?.private_key !== undefined) {
    throw Error('Для браузера нужна конфигурация Web из Firebase Console. Уберите приватный ключ.');
  }
  const firebase = {};
  for (const key of ['apiKey', 'projectId', 'authDomain', 'storageBucket', 'appId']) {
    if (typeof web?.[key] !== 'string' || !web[key].trim()) {
      throw Error('Проверьте поле ' + key + ' в ' + source);
    }
    firebase[key] = web[key].trim();
  }
  if (!/^[a-z0-9._-]+$/.test(firebase.storageBucket)) {
    throw Error('Укажите имя бакета без gs:// и пути к файлу.');
  }
  if (projectId && firebase.projectId !== projectId) {
    throw Error('GCLOUD_PROJECT и projectId в ' + source + ' не совпадают.');
  }
  return { firebase };
}

if (import.meta.main) {
  let web;
  try {
    web = JSON.parse(readFileSync(source, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    throw Error(
      'Сохраните конфигурацию Web в ' +
        source +
        ' в формате JSON. См. docs/architecture/firebase.md',
    );
  }
  const config = cloudConfig(web, process.env.GCLOUD_PROJECT);
  mkdirSync('.local/cloud', { recursive: true });
  writeFileSync('.local/cloud/config.json', JSON.stringify(config) + '\n');
}
