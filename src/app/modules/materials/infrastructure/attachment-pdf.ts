import { Injectable } from '@angular/core';
import { AttachmentDocument, AttachmentPdf } from '../domain/attachment-pdf';

@Injectable()
export class AttachmentPdfRenderer implements AttachmentPdf {
  async open(file: Blob): Promise<AttachmentDocument> {
    const api = await import('pdfjs-dist');
    api.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    const task = api.getDocument({
      data: await file.arrayBuffer(),
      wasmUrl: new URL('/wasm/', location.origin).href,
      maxImageSize: 24_000_000,
    });
    try {
      const pdf = await task.promise;
      return {
        pages: pdf.numPages,
        close: () => {
          void task.destroy();
        },
        async page(number: number) {
          const item = await pdf.getPage(number);
          try {
            const size = item.getViewport({ scale: 1 });
            const viewport = item.getViewport({
              scale: Math.min(1500 / size.width, 2400 / size.height),
            });
            const canvas = document.createElement('canvas');
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            await item.render({ canvas, viewport }).promise;
            return canvas.toDataURL('image/jpeg', 0.92);
          } finally {
            item.cleanup();
          }
        },
      };
    } catch (e) {
      await task.destroy();
      throw e;
    }
  }
}
