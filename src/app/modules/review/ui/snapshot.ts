import { Entry } from '../../books/domain/book';
import { CardPhotos } from '../../training/application/card-photos';
import { CardSnapshot } from '../../../core/domain/card-reviews';
import scenes from '../../../../../content/pkkya-1/scenes.json';

export async function cardSnapshot(
  entry: Entry,
  photos: CardPhotos,
  frame = -1,
): Promise<CardSnapshot> {
  const scene = (scenes as Record<string, { keys: string[]; caption?: string }>)[entry.id];
  const frames = await photos.load(entry.id).catch(() => undefined);
  const data = {
    edition: 'pkkya-1',
    id: entry.id,
    lesson: entry.lesson,
    page: entry.page,
    word: entry.word,
    translation: entry.ru,
    ipa: entry.ipa,
    keys: scene?.keys ?? [],
    caption: scene?.caption ?? '',
  };
  const raw = JSON.stringify([data, scene, frames?.frames.map((f) => f.photo.src)]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return {
    ...data,
    frame,
    version: Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join(''),
  };
}
