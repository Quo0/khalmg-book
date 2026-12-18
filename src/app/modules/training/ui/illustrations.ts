// Ключ — постоянный идентификатор слова в учебнике. Изображения лежат в public.
export const illustrations: Readonly<Partial<Record<string, string>>> = {
  'p1-3-45': '/steppe.svg', // тег · степь
};

// Пока примеряем один рисунок ко всем карточкам. null вернёт иллюстрации по ключу слова.
const cardPreview: string | null = '/saiga.png';

export function cardIllustration(wordId: string) {
  return cardPreview ?? illustrations[wordId];
}
