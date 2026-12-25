import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const base = new URL('../../../../', import.meta.url);
const content = new URL('content/pkkya-1/', base);
const read = (name) => JSON.parse(readFileSync(new URL(name + '.json', content), 'utf8'));
const number = Number(process.argv[2]);
const lesson = read('sections').find((s) => s.lesson === number);
if (!lesson) {
  console.error('Укажите номер урока из sections.json. Например, inspect.mjs 3');
  process.exit(1);
}

const stem = String(number).padStart(2, '0');
const range = (from, to) => (from === to ? from : from + '–' + to);
const pdf = new URL('.local/book/' + lesson.id + '.pdf', base);
console.log(
  'Урок %d · %s · печатные стр. %s',
  number,
  lesson.title,
  range(lesson.start - 1, lesson.end - 1),
);
console.log(
  'Словарь · стр. %s. Грамматика · стр. %s · %s',
  range(lesson.vocab, lesson.vocabEnd),
  lesson.grammar,
  lesson.topic,
);
console.log('Локальный раздел ·', existsSync(pdf) ? fileURLToPath(pdf) : 'файл отсутствует');
const exercises = read('exercises').filter((x) => x.kind === 'lesson' && x.lesson === number);
console.log('Упражнения (%d)', exercises.length);
for (const e of exercises)
  console.log('%s · стр. %s · %s', e.number, range(e.page, e.endPage), e.id);

for (const suffix of ['', '-extra']) {
  if (suffix && !existsSync(new URL(stem + suffix + '.json', content))) continue;
  const rows = read(stem + suffix);
  console.log('%s (%d)', suffix ? 'Дополнительные слова' : 'Слова урока', rows.length);
  rows.forEach(([word, , pos, ru], i) =>
    console.log('p1-%d%s-%d · %s · %s · %s', number, suffix, i + 1, word, pos, ru),
  );
}
const pack = 'grammar/' + stem;
if (existsSync(new URL(pack + '.json', content))) {
  console.log('Существующие темы');
  for (const u of read(pack).units)
    console.log('%s · %s · стр. %d · %d заданий', u.id, u.title, u.rule, u.items.length);
}
