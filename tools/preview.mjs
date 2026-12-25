import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import { extname } from 'node:path';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
  '.mp3': 'audio/mpeg',
};

// Перемотка в браузере использует один байтовый диапазон.
async function serveAudio(file, req, res) {
  const { size } = await fs.stat(file);
  const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  const partial = req.method === 'GET' && match && (match[1] || match[2]);
  let start = 0;
  let end = size - 1;
  res.setHeader('Content-Type', types[extname(file)]);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'no-cache');
  if (partial) {
    if (!match[1]) start = Math.max(0, size - Number(match[2]));
    else {
      start = Number(match[1]);
      if (match[2]) end = Math.min(end, Number(match[2]));
    }
    if (start > end) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
  }
  res.writeHead(partial ? 206 : 200, { 'Content-Length': end - start + 1 });
  if (req.method === 'HEAD') return res.end();
  const stream = createReadStream(file, { start, end });
  res.on('close', () => stream.destroy());
  stream.on('error', () => res.destroy()).pipe(res);
}
export function createPreview(cloud, emulatorConfig) {
  const root = cloud ? 'dist/khalmg-book-cloud/browser' : 'dist/khalmg-book/browser';
  return createServer(previewHandler(root, cloud, emulatorConfig));
}

export function previewHandler(root, cloud = false, emulatorConfig) {
  return async (req, res) => {
    const port = req.socket.localPort;
    if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host))
      return res.writeHead(403).end();
    const path = new URL(req.url, 'http://127.0.0.1').pathname;
    if (!/^\/[A-Za-z0-9._/-]*$/.test(path) || path.includes('..')) return res.writeHead(400).end();
    if (
      path === '/config.json' &&
      emulatorConfig?.emulators &&
      emulatorConfig.firebase.projectId === 'demo-khalmg'
    ) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(emulatorConfig));
    }
    const file =
      !cloud && /^\/book\/[a-z\d-]+\.pdf$/.test(path)
        ? '.local' + path
        : root + (extname(path) ? path : '/index.html');
    try {
      if (file.endsWith('.mp3')) return await serveAudio(file, req, res);
      const data = await fs.readFile(file);
      res
        .writeHead(200, {
          'Content-Type': types[extname(file)] || 'application/octet-stream',
          'Cache-Control': 'no-cache',
        })
        .end(data);
    } catch {
      res.writeHead(404).end();
    }
  };
}

if (import.meta.main) {
  const cloud = process.argv.includes('--cloud');
  const port = Number(process.env.PORT || (cloud ? 4372 : 4370));
  createPreview(cloud).listen(port, '127.0.0.1', () =>
    console.log('Хальмг book http://127.0.0.1:' + port),
  );
}
