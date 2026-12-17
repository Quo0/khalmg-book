import { inject, Injectable } from '@angular/core';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  BookRepository,
  DocumentRenderer,
  Section,
  Crop,
  sectionAt,
  sections,
} from '../domain/book';

import { bookCache } from '../../../core/domain/device-files';
import { ActiveProfile, FileStorage } from '../../../core/domain/cloud';
import checksums from '../../../../../content/pkkya-1/checksums.json';
const sourceDigest = '9826681d92ce6b4a2400c9628900b5835f4140a08a5626f68ae5d6de3bc28d67';
async function validate(bytes: Uint8Array<ArrayBuffer>, part?: Section) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  if (
    Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, '0')).join('') !==
    (part ? checksums[part.id as keyof typeof checksums] : sourceDigest)
  )
    throw Error(
      part
        ? 'Раздел повреждён. Повторите загрузку.'
        : 'Нужен оригинальный файл «ПККЯ часть 1.pdf» издания 2011 года',
    );
}
@Injectable()
export class CachedBookRepository implements BookRepository {
  private session = inject(ActiveProfile);
  private storage = inject(FileStorage);
  private open() {
    return caches.open(bookCache(this.session.require().id));
  }
  private url(id: string) {
    return new URL('/book/' + id + '.pdf', location.origin).href;
  }
  async import(file: File) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    await validate(bytes);
    await (await this.open()).put(this.url('original'), new Response(file));
  }
  async saved() {
    const names = new Set((await (await this.open()).keys()).map((q) => q.url));
    return sections
      .filter((s) => names.has(this.url('original')) || names.has(this.url(s.id)))
      .map((s) => s.id);
  }
  async download(s: Section): Promise<'book' | 'section'> {
    const result = await this.bytes(s);
    return result.full ? 'book' : 'section';
  }
  async bytes(s: Section) {
    const cache = await this.open();
    // Cache API entries can be truncated or corrupted after a successful download.
    for (const full of [true, false]) {
      const url = this.url(full ? 'original' : s.id);
      const cached = await cache.match(url);
      if (!cached) continue;
      try {
        const bytes = new Uint8Array(await cached.arrayBuffer());
        await validate(bytes, full ? undefined : s);
        return { bytes, first: full ? 1 : s.start, full };
      } catch {
        await cache.delete(url);
      }
    }
    if (!this.session.require().local) {
      const original = await this.storage.get('library/pkkya1.pdf');
      const bytes = new Uint8Array(await original.arrayBuffer());
      await validate(bytes);
      await cache.put(this.url('original'), new Response(original));
      return { bytes, first: 1, full: true };
    }
    const result = await fetch(this.url(s.id));
    const buf = new Uint8Array(await result.arrayBuffer());
    if (!result.ok || new TextDecoder().decode(buf.slice(0, 5)) !== '%PDF-')
      throw Error('Выберите исходный PDF в загрузках');
    await validate(buf, s);
    await cache.put(
      this.url(s.id),
      new Response(buf, { headers: { 'content-type': 'application/pdf' } }),
    );
    return { bytes: buf, first: s.start, full: false };
  }
  async remove(s: Section) {
    const cache = await this.open();
    if (await cache.match(this.url('original')))
      throw Error('Для цельного PDF используйте «Удалить книгу»');
    await cache.delete(this.url(s.id));
  }
  async clear() {
    await caches.delete('khalmg-pkkya1-v1-' + this.session.require().id);
  }
}
@Injectable()
export class PdfRenderer implements DocumentRenderer {
  private books = inject(BookRepository);
  private doc?: Promise<{ pdf: PDFDocumentProxy; first: number; destroy: () => Promise<void> }>;
  private section = '';
  private raster?: { page: number; width: number; image: Promise<HTMLCanvasElement> };
  reset() {
    const doc = this.doc;
    this.doc = undefined;
    this.raster = undefined;
    this.section = '';
    void doc?.then(({ destroy }) => destroy()).catch(() => {});
  }
  private async load(s: Section) {
    const api = await import('pdfjs-dist');
    api.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    const { bytes, first } = await this.books.bytes(s);
    const task = api.getDocument({ data: bytes, wasmUrl: new URL('/wasm/', location.origin).href });
    return { pdf: await task.promise, first, destroy: () => task.destroy() };
  }
  private async rasterize(page: number, width: number) {
    const s = sectionAt(page);
    if (!s) throw Error('Страница вне диапазона');
    if (!this.doc || this.section !== s.id) {
      this.reset();
      this.section = s.id;
      this.doc = this.load(s);
    }
    const { pdf, first } = await this.doc;
    const item = await pdf.getPage(page + 2 - first);
    const viewport = item.getViewport({ scale: width / item.getViewport({ scale: 1 }).width });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = Math.round(viewport.height);
    await item.render({ canvas, viewport }).promise;
    item.cleanup();
    return canvas;
  }
  async render(page: number, width: number, crop?: Crop, side?: 'k' | 'r' | 'all') {
    try {
      if (this.raster?.page !== page || this.raster.width !== width) {
        const image = this.rasterize(page, width);
        this.raster = { page, width, image };
      }
      const canvas = await this.raster.image;
      if (!crop) return canvas.toDataURL('image/jpeg', 0.91);
      const scale = width / 1550;
      if (side === 'all') {
        const widths = [210, crop.word, crop.translation, 1335];
        const max = Math.max(...widths.slice(1).map((w, i) => w - widths[i]));
        const stack = document.createElement('canvas');
        stack.width = Math.ceil(max * scale);
        stack.height = Math.ceil((crop.bottom - crop.top + 6) * 3 * scale);
        const ctx = stack.getContext('2d')!;
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, stack.width, stack.height);
        for (let i = 0; i < 3; i++) {
          const w = (widths[i + 1] - widths[i]) * scale,
            h = (crop.bottom - crop.top) * scale;
          ctx.drawImage(
            canvas,
            widths[i] * scale,
            crop.top * scale,
            w,
            h,
            0,
            i * (h + 6 * scale),
            w,
            h,
          );
        }
        return stack.toDataURL();
      }
      const x = side === 'r' ? crop.translation : (crop.wordStart ?? 210);
      const end = side === 'k' ? crop.word : 1335;
      const cut = document.createElement('canvas');
      cut.width = (end - x) * scale;
      cut.height = (crop.bottom - crop.top) * scale;
      cut
        .getContext('2d')!
        .drawImage(
          canvas,
          x * scale,
          crop.top * scale,
          cut.width,
          cut.height,
          0,
          0,
          cut.width,
          cut.height,
        );
      return cut.toDataURL();
    } catch (e) {
      if (this.raster?.page === page) this.reset();
      throw e;
    }
  }
}
