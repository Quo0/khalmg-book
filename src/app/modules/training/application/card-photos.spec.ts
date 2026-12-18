import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardPhotos } from './card-photos';

afterEach(() => vi.unstubAllGlobals());

describe('Пакеты иллюстраций', () => {
  it('повторно запрашивает недоступный пакет и использует его для других слов', async () => {
    const fetchPhoto = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ g1: { src: 'data:image/webp;base64,photo' } }));
    vi.stubGlobal('fetch', fetchPhoto);
    const photos = new CardPhotos();
    await expect(photos.load('p1-21-7')).rejects.toThrow('недоступен');
    const [knee, head] = await Promise.all([
      photos.load('p1-21-extra-1'),
      photos.load('p1-21-extra-5'),
    ]);
    expect(fetchPhoto).toHaveBeenCalledTimes(2);
    expect(fetchPhoto).toHaveBeenCalledWith('/card-photos/g.json');
    expect(knee.frames[0].photo).toBe(head.frames[0].photo);
    expect(knee.level).toBeGreaterThan(head.level!);
  });

  it('сохраняет порядок кадров и показывает авторство каждого снимка один раз', async () => {
    const fetchPhoto = vi.fn(async (path: string) =>
      Response.json(path.endsWith('c.json') ? { c52: { src: 'apple' } } : { f16: { src: 'pear' } }),
    );
    vi.stubGlobal('fetch', fetchPhoto);
    const art = await new CardPhotos().load('p1-14-12');
    expect(art.frames.map((f) => f.photo.src)).toEqual(['apple', 'pear', 'apple']);
    expect(art.sources).toHaveLength(2);
    expect(art.parts?.[1]).toBe('среди');
    expect(art.focus).toBe(1);
    expect(fetchPhoto).toHaveBeenCalledTimes(2);
  });
});
