import fs from 'node:fs';
import assert from 'node:assert/strict';
const raw = fs.readFileSync('ROADMAP.md', 'utf8').replaceAll('\r\n', '\n');
const table = raw.split('\nДля работы по веткам')[0].trim();
const rows = table.split('\n').filter((l) => l.startsWith('| [P'));
assert.equal(rows.length, 60);
for (const [i, row] of rows.entries()) {
  const id = 'P' + String(i).padStart(2, '0');
  const filename = 'docs/tasks/' + id + '.md';
  const source = fs.readFileSync(filename, 'utf8');
  const name = row.split('|')[2].trim(),
    status = row.split('|')[3].trim();
  assert.ok(
    row.includes('(' + filename + ')') &&
      source.startsWith('# ' + id + ' · ' + name) &&
      source.includes('**' + status + '**'),
    id,
  );
}
const dest = 'docs/tasks/index.md';
const index = table.replaceAll('](docs/tasks/', '](./') + '\n';
if (process.argv.includes('--check'))
  assert.equal(
    fs.readFileSync(dest, 'utf8').replaceAll('\r\n', '\n'),
    index,
    'Run npm run docs:index',
  );
else fs.writeFileSync(dest, index);
console.log('Проверено ' + rows.length + ' задач');
