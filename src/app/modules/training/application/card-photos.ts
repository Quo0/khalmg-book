import { Injectable } from '@angular/core';
import scenes from '../../../../../content/pkkya-1/scenes.json';

interface Scene {
  keys: string[];
  caption?: string;
  op?: string;
  level?: number;
  point?: number[];
  layer?: number;
  note?: string;
}

interface Photo {
  name: string;
  page: string;
  license: string;
  link: string;
  credit: string;
  pos: string;
  src: string;
}

const index: Record<string, Scene> = scenes;
type Pack = Record<string, Photo>;

@Injectable({ providedIn: 'root' })
export class CardPhotos {
  // При открытии настроек показываем авторов последней иллюстрации за этот сеанс.
  lastShown?: string;
  private readonly packs = new Map<string, Promise<Pack>>();

  private pack(prefix: string) {
    const cached = this.packs.get(prefix);
    if (cached) return cached;
    const pending = fetch('/card-photos/' + prefix + '.json')
      .then(async (response) => {
        if (!response.ok) throw new Error('Пакет иллюстраций недоступен');
        return (await response.json()) as Pack;
      })
      .catch((error) => {
        this.packs.delete(prefix);
        throw error;
      });
    this.packs.set(prefix, pending);
    return pending;
  }

  async load(id: string) {
    const scene = index[id];
    const focus =
      scene.op === '!'
        ? 0
        : scene.op === '?' || (scene.op === '~' && scene.keys[0] !== scene.keys[1])
          ? 1
          : -1;
    const frames = await Promise.all(
      scene.keys.map(async (key) => {
        const photo = (await this.pack(key[0]))[key];
        if (!photo?.src) throw new Error('Нет иллюстрации для ' + id);
        // В узком кадре оставляем голову птицы в поле зрения.
        const offset: Record<string, number> = { a1: 19, a6: 34, a10: 54 };
        const x = scene.keys.length > 1 ? (offset[key] ?? 50) : 50;
        const position = x + '% ' + (photo.pos === 'f' ? 50 : photo.pos) + '%';
        return { key, photo, position };
      }),
    );
    return {
      ...scene,
      focus,
      frames,
      sources: [...new Set(frames.map((frame) => frame.photo))],
      parts: scene.caption?.split(/\[([^\]]+)\]/),
    };
  }
}
