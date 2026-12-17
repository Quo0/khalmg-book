import { inject, Injectable, resource, signal } from '@angular/core';
import { BookRepository, DocumentRenderer, Section, sections, OfflineShell } from '../domain/book';
import { StudyService } from '../../../core/application/study.service';
@Injectable({ providedIn: 'root' })
export class Downloads {
  private books = inject(BookRepository);
  private shell = inject(OfflineShell);
  offline = resource({ loader: () => this.shell.ready() });
  private renderer = inject(DocumentRenderer);
  private study = inject(StudyService);
  saved = resource({ loader: () => this.books.saved(), defaultValue: [] });
  busy = signal(false);
  async update(fn: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await fn();
      this.renderer.reset();
      this.study.flash('Готово');
    } catch (e) {
      this.study.fail(e);
    } finally {
      this.busy.set(false);
      this.saved.reload();
    }
  }
  run(s?: Section) {
    return this.update(async () => {
      if (s) {
        if (this.saved.value().includes(s.id)) await this.books.remove(s);
        else await this.books.download(s);
        return;
      }
      for (const section of sections) {
        if ((await this.books.download(section)) === 'book') break;
        this.saved.reload();
      }
    });
  }
  import(file: File) {
    return this.update(() => this.books.import(file));
  }
  clear() {
    if (confirm('Удалить все страницы с устройства? Заметки и прогресс сохранятся.'))
      void this.update(() => this.books.clear());
  }
}
