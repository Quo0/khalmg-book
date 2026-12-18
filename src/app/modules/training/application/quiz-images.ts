import { inject, Injectable } from '@angular/core';
import { DocumentRenderer, Entry } from '../../books/domain/book';
import type { Question, Side } from '../domain/quiz';

type Part = Side | 'all';
@Injectable()
export class QuizImages {
  private renderer = inject(DocumentRenderer);

  async prepare(round: Question[], signal: AbortSignal) {
    const cuts = new Map<string, { word: Entry; part: Part }>();
    const add = (word: Entry, part: Part) => cuts.set(word.id + ':' + part, { word, part });
    for (const q of round) {
      add(q.target, q.side);
      add(q.target, 'all');
      for (const option of q.options) add(option, q.side === 'k' ? 'r' : 'k');
    }
    return this.render(cuts, signal);
  }

  async pairs(words: Entry[], signal: AbortSignal) {
    const cuts = new Map<string, { word: Entry; part: Part }>();
    for (const word of words) {
      for (const part of ['k', 'r'] as const) cuts.set(word.id + ':' + part, { word, part });
    }
    return this.render(cuts, signal);
  }

  private async render(cuts: Map<string, { word: Entry; part: Part }>, signal: AbortSignal) {
    // Rasterize each page once. The shared renderer only keeps one PDF open.
    const images: Record<string, string> = {};
    const ordered = [...cuts.entries()].sort(([, a], [, b]) => a.word.page - b.word.page);
    for (const [key, { word, part }] of ordered) {
      signal.throwIfAborted();
      images[key] = await this.renderer.render(word.page, 1550, word.crop, part);
    }
    return images;
  }
}
