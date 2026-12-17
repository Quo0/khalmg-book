import type { Material } from '../../../core/domain/cloud';

export const maxBytes = 32 * 1024 * 1024;
export const materialTypes = {
  image: { label: 'Фото', icon: 'pi-image' },
  audio: { label: 'Аудио', icon: 'pi-volume-up' },
  video: { label: 'Видео', icon: 'pi-video' },
  pdf: { label: 'PDF', icon: 'pi-file-pdf' },
  link: { label: 'Ссылка', icon: 'pi-link' },
};
type Kind = keyof typeof materialTypes;
interface Preview {
  url: string;
  source: string;
  kind: Kind;
  embed?: string;
}

export function fileError(file: Pick<File, 'type' | 'size'>) {
  if (!file.size) return 'Файл пуст. Выберите другой или повторите запись.';
  if (file.size >= maxBytes) return 'Выберите файл меньше 32 МиБ.';
  if (!/^(audio\/.+|image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type))
    return 'Подойдут JPEG, PNG, WebP, PDF или аудиофайл.';
  return '';
}

// An iframe receives only a canonical player URL assembled here, never the submitted URL.
export function linkPreview(value: string): Preview | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  const host = url.host.replace(/^www\./, '');
  const path = url.pathname;
  const link: Preview = { url: url.href, source: host, kind: 'link' };
  const video = (source: string, embed: string): Preview => ({
    ...link,
    kind: 'video',
    source,
    embed,
  });
  let id;
  if (host === 'youtu.be') id = path.match(/^\/([^/]+)\/?$/)?.[1];
  if (
    ['youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'music.youtube.com'].includes(host)
  ) {
    id =
      path === '/watch'
        ? url.searchParams.get('v')
        : path.match(/^\/(?:embed|shorts|live)\/([^/]+)\/?$/)?.[1];
  }
  if (id && /^[\w-]{11}$/.test(id)) {
    const start = url.searchParams.get('start') || url.searchParams.get('t') || '';
    const seconds = start.match(/^(\d{1,6})s?$/)?.[1];
    return video(
      'YouTube',
      'https://www.youtube-nocookie.com/embed/' + id + (seconds ? '?start=' + seconds : ''),
    );
  }
  const vimeo = path.match(/^\/(?:video\/)?(\d+)\/?$/);
  if (vimeo && (host === 'vimeo.com' || host === 'player.vimeo.com'))
    return video('Vimeo', 'https://player.vimeo.com/video/' + vimeo[1]);
  const rutube = path.match(/^\/(?:video|shorts|play\/embed)\/([a-f0-9]{32})\/?$/i);
  if (rutube && host === 'rutube.ru')
    return video('Rutube', 'https://rutube.ru/play/embed/' + rutube[1]);
  if (/\.(mp4|m4v|webm|ogv|mov)$/i.test(path)) link.kind = 'video';
  if (/\.(mp3|m4a|aac|ogg|opus|wav|flac|weba)$/i.test(path)) link.kind = 'audio';
  if (/\.(png|jpe?g|webp|gif|avif)$/i.test(path)) link.kind = 'image';
  return link;
}

export function materialKind(m: Pick<Material, 'path' | 'mime' | 'url'>): Kind {
  if (!m.path) return linkPreview(m.url)?.kind ?? 'link';
  if (m.mime?.startsWith('audio/')) return 'audio';
  if (m.mime?.startsWith('image/')) return 'image';
  return 'pdf';
}
