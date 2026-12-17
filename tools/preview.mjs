import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import { extname } from 'node:path';
const root = 'dist/khalmg-book/browser';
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
};
const port = Number(process.env.PORT || 4370);
createServer(async (req, res) => {
  if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host))
    return res.writeHead(403).end();
  const path = new URL(req.url, 'http://127.0.0.1').pathname;
  if (!/^\/[A-Za-z0-9._/-]*$/.test(path) || path.includes('..')) return res.writeHead(400).end();
  const file = /^\/book\/[a-z\d-]+\.pdf$/.test(path)
    ? '.local' + path
    : root + (extname(path) ? path : '/index.html');
  try {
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
}).listen(port, '127.0.0.1', () => console.log('Хальмг book http://127.0.0.1:' + port));
