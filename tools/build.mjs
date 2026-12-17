import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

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
const dir = args.includes('--configuration=production,cloud')
  ? '.local/build-cloud'
  : '.local/build';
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
