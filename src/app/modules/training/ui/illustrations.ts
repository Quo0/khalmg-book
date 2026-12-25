import { catalog, Entry } from '../../books/domain/book';

const ids = new Set(catalog.map((entry) => entry.id));

export function cardIllustration(entry: Entry) {
  if (entry.topic === 'colors') return entry.id;
  // По одному русскому переводу нельзя отличить, например, лук для стрельбы от овоща.
  const id = entry.lesson
    ? entry.id
    : catalog.find((row) => row.word === entry.word && row.ru === entry.ru)?.id;
  return id && ids.has(id) ? id : undefined;
}
