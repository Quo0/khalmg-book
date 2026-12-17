import { createServer } from 'node:http';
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
};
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
