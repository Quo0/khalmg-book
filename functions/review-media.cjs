const { getStorage } = require('firebase-admin/storage');
const { HttpsError } = require('firebase-functions/v2/https');
const { createHash, randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');
const limit = 32 * 1024 * 1024;
const bucket = () =>
  getStorage().bucket(
    process.env.FUNCTIONS_EMULATOR === 'true'
      ? process.env.GCLOUD_PROJECT + '.appspot.com'
      : undefined,
  );
const file = (path) => bucket().file(path);
function check(ok, message = 'Проверьте данные обращения') {
  if (!ok) throw new HttpsError('invalid-argument', message);
}
function uuid(v) {
  check(typeof v === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v));
  return v;
}
// Force a single local stream. Never let a playlist resolve URLs or read server files.
const formats = {
  'image/jpeg': 'mjpeg',
  'image/png': 'png_pipe',
  'image/webp': 'webp_pipe',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/webm': 'matroska',
  'audio/ogg': 'ogg',
  'audio/mp4': 'mov',
  'audio/x-m4a': 'mov',
  'audio/aac': 'aac',
  'audio/flac': 'flac',
};
async function decode(bytes, type) {
  const image = type.startsWith('image/');
  const format = formats[type];
  check(typeof format === 'string', 'Формат файла не поддерживается.');
  const ok = await new Promise((resolve) => {
    const proc = spawn(
      require('@ffmpeg-installer/ffmpeg').path,
      [
        '-v',
        'error',
        '-xerror',
        '-nostdin',
        '-protocol_whitelist',
        'pipe',
        '-max_alloc',
        '67108864',
        '-threads',
        '1',
        '-f',
        format,
        '-i',
        'pipe:0',
        '-map',
        image ? '0:v:0' : '0:a:0',
        ...(image
          ? ['-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo']
          : ['-t', '1', '-ar', '8000', '-ac', '1', '-f', 's16le']),
        'pipe:1',
      ],
      { windowsHide: true, timeout: 6000, stdio: ['pipe', 'pipe', 'ignore'] },
    );
    let n = 0;
    proc.stdout.on('data', (chunk) => (n += chunk.length));
    proc.once('error', () => resolve(false));
    proc.once('close', (code) => resolve(code === 0 && n > 0));
    proc.stdin.on('error', () => {});
    proc.stdin.end(bytes);
  });
  check(ok, 'Файл повреждён или не воспроизводится.');
}
async function prepare(list, author, review, audioWord, groupSource) {
  check(Array.isArray(list) && list.length <= 5, 'Можно прикрепить до пяти файлов.');
  let total = 0;
  const files = [];
  for (const item of list) {
    const source = file(groupSource || 'reviewInbox/' + author + '/' + uuid(item.id));
    const [info] = await source.getMetadata();
    const type = info.contentType.split(';')[0].toLowerCase();
    total += Number(info.size);
    check(Number(info.size) > 0 && total < limit, 'Размер вложений должен быть меньше 32 МиБ.');
    const [bytes] = await source.download();
    if (audioWord) check(type.startsWith('audio/'), 'Ожидался аудиофайл.');
    await decode(bytes, type);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (item.sha256) check(sha256 === item.sha256, 'Файл изменился при отправке.');
    const id = randomUUID();
    const path = audioWord
      ? 'bookAudio/' + audioWord + '/' + review
      : 'reviewMedia/' + review + '/' + id;
    await file(path).save(bytes, {
      resumable: false,
      metadata: { contentType: type, cacheControl: 'private, no-store' },
    });
    files.push({
      id,
      type,
      size: bytes.length,
      sha256,
      name: String(item.name || 'Вложение').slice(0, 140),
    });
  }
  return files;
}
module.exports = { bucket, file, check, uuid, prepare, decode };
