import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

// Give the document and its Angular worker manifest the same identity, including rebuilds of a commit.
let commit = 'local';
try {
  commit = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
} catch {
  // A local source archive has no .git directory.
}
const build = Date.now() + '-' + commit;
const args = process.argv.slice(2);
const { values } = parseArgs({
  args,
  options: { configuration: { type: 'string', short: 'c' }, 'output-path': { type: 'string' } },
  strict: false,
});
const cloud = values.configuration?.split(',').includes('cloud');
const dir = cloud ? '.local/build-cloud' : '.local/build';
mkdirSync(dir, { recursive: true });
const html = readFileSync('src/index.html', 'utf8');
writeFileSync(
  dir + '/index.html',
  html.replace('</head>', '<meta name="kb-build" content="' + build + '" /></head>'),
);
const config = JSON.parse(readFileSync('ngsw-config.json', 'utf8'));
writeFileSync(dir + '/ngsw-config.json', JSON.stringify({ ...config, appData: { build } }));
console.log('Хальмг book · ' + build);
execFileSync(
  process.execPath,
  [
    'node_modules/@angular/cli/bin/ng.js',
    'build',
    ...args,
    '--index=' + dir + '/index.html',
    '--service-worker=' + dir + '/ngsw-config.json',
  ],
  { stdio: 'inherit' },
);

// Angular 22.3.3 считает любой известный манифест актуальным, даже если при навигации
// отдаёт другую сборку. При повторной публикации штатный setupUpdate проверит комплектность
// файлов, сохранит latestHash и известит открытые вкладки.
const output = values['output-path'] ?? (cloud ? 'dist/khalmg-book-cloud' : 'dist/khalmg-book');
const workerPath = join(output, 'browser', 'ngsw-worker.js');
const worker = readFileSync(workerPath, 'utf8');
const known =
  /this\.versions\.has\(hash\)(?=\) \{\s+await this\.notifyClientsAboutNoNewVersionDetected\()/g;
if (worker.match(known)?.length !== 1)
  throw Error('Изменился код Angular Service Worker. Проверьте обработку повторной публикации.');
writeFileSync(workerPath, worker.replace(known, 'hash === this.latestHash'));
