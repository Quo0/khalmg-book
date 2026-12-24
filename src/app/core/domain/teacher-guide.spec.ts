import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readGuide, searchGuide, guideTopics } from './teacher-guide';

const text = readFileSync('docs/teacher/index.md', 'utf8');
const articles = readGuide(text);

describe('Справочник преподавателя', () => {
  it('содержит все темы, включая личные ответы, и только известные ссылки', () => {
    const ids = articles.map((a) => a.id);
    expect(ids).toEqual(guideTopics);
    expect(new Set(ids).size).toBe(11);
    for (const link of text.matchAll(/\]\(([^)]+)\)/g)) {
      expect(ids.map((id) => '#' + id)).toContain(link[1]);
    }
    expect(articles.every((a) => a.title && a.markdown && !a.markdown.includes('{#'))).toBe(true);
    expect(readGuide(text.replaceAll('\n', '\r\n'))).toEqual(articles);
    expect(searchGuide(articles, '  ')).toEqual(articles);
  });
  it.each([
    ['не пришло письмо', 'invite'],
    ['НЕТ ЗАЧЕТА', 'journal'],
    ['нет зачёта', 'journal'],
    ['ошибка в переводе', 'remarks'],
    ['пригласить ученика', 'invite'],
    ['глазами ученика', 'preview'],
    ['аудиоответ', 'written'],
    ['личный комментарий', 'written'],
    ['создать группу', 'groups'],
    ['как назначить задание', 'assignment'],
    ['восстановить задание', 'changes'],
  ])('ищет «%s»', (query, expected) => {
    expect(searchGuide(articles, query)[0]?.id).toBe(expected);
  });
  it('объясняет, где найти просрочки', () => {
    expect(searchGuide(articles, 'просрочки')[0]?.markdown).toContain('С просрочками');
  });
  it('не находит произвольные слова и различает калмыцкие буквы', () => {
    expect(searchGuide(articles, 'несуществующая фраза')).toHaveLength(0);
    const example = readGuide('## Урок {#start}\n\nӘ Ө Ү Һ Җ Ң');
    expect(searchGuide(example, 'ә ө ү һ җ ң')).toHaveLength(1);
    expect(searchGuide(example, 'а о у х ж н')).toHaveLength(0);
  });
});
