export const guideTopics = [
  'start',
  'groups',
  'invite',
  'assignment',
  'written',
  'preview',
  'journal',
  'changes',
  'questions',
  'remarks',
  'materials',
] as const;
export type GuideTopic = (typeof guideTopics)[number];
export interface GuideArticle {
  id: GuideTopic;
  title: string;
  markdown: string;
}

export function readGuide(markdown: string): GuideArticle[] {
  const text = markdown.replaceAll('\r\n', '\n');
  const headings = [...text.matchAll(/^## (.+?) \{#([a-z-]+)\}$/gm)];
  return headings.flatMap(([line, title, anchor], index) => {
    const id = guideTopics.find((key) => key === anchor);
    const start = headings[index].index + line.length;
    return id
      ? [{ id, title, markdown: text.slice(start, headings[index + 1]?.index).trim() }]
      : [];
  });
}

const hints: Record<GuideTopic, string> = {
  start: 'с чего начать первый урок вход кабинет',
  groups: 'архив групп восстановить группу сменить группу',
  invite: 'не пришло письмо добавить ученика приглашение ссылка почта исключить ученика',
  assignment: 'как назначить задание создать задание уведомления срок домашнее задание черновики',
  written: 'аудиоответ личный комментарий проверка работ письменный ответ запись голоса сдача',
  preview: 'предпросмотр проверить урок проверить задание',
  journal: 'нет зачета прогресс баллы просрочки результаты синхронизация',
  changes: 'восстановить задание удалить задание корзина отменить задание изменить срок',
  questions: 'диалог вопрос ученика переписка',
  remarks:
    'ошибка в переводе замечание к карточке уточнение администратору обращения тренировка грамматика',
  materials: 'озвучка произношение добавить файл материалы группы',
};

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export function searchGuide(articles: GuideArticle[], query: string): GuideArticle[] {
  const phrase = normalize(query);
  if (!phrase) return articles;
  const words = phrase.split(' ');
  return articles
    .flatMap((article) => {
      const title = normalize(article.title);
      const keywords = normalize(hints[article.id]);
      const body = normalize(article.markdown);
      const all = title + ' ' + keywords + ' ' + body;
      if (!words.every((word) => all.includes(word))) return [];
      const score = title.includes(phrase)
        ? 4
        : keywords.includes(phrase)
          ? 3
          : body.includes(phrase)
            ? 2
            : 1;
      return [{ article, score }];
    })
    .sort((a, b) => b.score - a.score)
    .map((row) => row.article);
}
