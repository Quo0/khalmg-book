import { expect, it } from 'vitest';
import { fileError, linkPreview, materialKind, maxBytes } from './material';

it.each([
  ['youtu.be/abcd1234_-A?t=35', 'https://www.youtube-nocookie.com/embed/abcd1234_-A?start=35'],
  [
    'www.youtube.com/watch?v=abcd1234_-A&list=ignore',
    'https://www.youtube-nocookie.com/embed/abcd1234_-A',
  ],
  ['m.youtube.com/shorts/abcd1234_-A', 'https://www.youtube-nocookie.com/embed/abcd1234_-A'],
  ['youtube-nocookie.com/embed/abcd1234_-A', 'https://www.youtube-nocookie.com/embed/abcd1234_-A'],
  ['vimeo.com/123456', 'https://player.vimeo.com/video/123456'],
  [
    'rutube.ru/video/0123456789abcdef0123456789abcdef/',
    'https://rutube.ru/play/embed/0123456789abcdef0123456789abcdef',
  ],
])('создаёт адрес плеера для %s', (url, embed) => {
  expect(linkPreview('https://' + url)).toMatchObject({ kind: 'video', embed });
});

it('не встраивает произвольный сайт и не пропускает небезопасные ссылки', () => {
  for (const url of [
    'youtube.com.example.org/watch?v=abcd1234_-A',
    'youtu.be/abcd1234_-A/more',
    'youtube.com/watch?v=abc%2Fdef',
    'vimeo.com:444/123',
    'example.org/?video=.mp4',
  ]) {
    expect(linkPreview('https://' + url)).toMatchObject({ kind: 'link' });
  }
  for (const url of [
    'javascript:alert(1)',
    'http://example.org',
    'data:text/html,hi',
    'https://youtube.com@example.org/',
    'https://',
  ])
    expect(linkPreview(url)).toBeNull();
});

it('различает прямые ссылки и файлы из хранилища', () => {
  expect(linkPreview('https://cdn.example.org/test.MP4?key=1')?.kind).toBe('video');
  expect(linkPreview('https://cdn.example.org/file.mp3')?.kind).toBe('audio');
  expect(linkPreview('https://cdn.example.org/photo.webp#test')?.kind).toBe('image');
  expect(materialKind({ path: 'groups/a/b', mime: 'audio/webm;codecs=opus', url: '' })).toBe(
    'audio',
  );
  expect(materialKind({ path: 'groups/a/b', mime: 'application/pdf', url: '' })).toBe('pdf');
});

it('проверяет формат и строгую границу Storage', () => {
  for (const type of [
    'audio/webm',
    'audio/mp4',
    'image/jpeg',
    'image/webp',
    'image/png',
    'application/pdf',
  ]) {
    expect(fileError({ type, size: maxBytes - 1 })).toBe('');
    expect(fileError({ type, size: maxBytes })).toBeTruthy();
    expect(fileError({ type, size: 0 })).toBeTruthy();
  }
  expect(fileError({ type: 'image/svg+xml', size: 1 })).toBeTruthy();
  expect(fileError({ type: 'text/html', size: 1 })).toBeTruthy();
});
