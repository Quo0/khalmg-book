import { computed, inject, Injectable, resource, signal } from '@angular/core';
import { BookRepository, DocumentRenderer, Section, sections, OfflineShell } from '../domain/book';
import { StudyService } from '../../../core/application/study.service';
@Injectable({ providedIn: 'root' })
export class Downloads {
  private books = inject(BookRepository);
  private shell = inject(OfflineShell);
  offline = resource({ loader: () => this.shell.ready() });
  private renderer = inject(DocumentRenderer);
  private study = inject(StudyService);
  saved = resource({ loader: () => this.books.saved(), defaultValue: { ids: [], whole: false } });
  bySection = computed(() => this.study.user()?.local && !this.saved.value().whole);
  preserved = computed(() =>
    this.study.user()?.local
      ? 'Оригинал учебника, заметки и прогресс сохранятся.'
      : 'Учебник останется на сервере. Заметки и прогресс сохранятся.',
  );
  pending = signal('');
  busy = computed(() => !!this.pending() || this.saved.isLoading());
  private async update(message: string, fn: () => Promise<void>) {
    if (this.busy()) return;
    this.pending.set(message);
    try {
      await fn();
      this.renderer.reset();
      this.study.flash('Готово');
    } catch (e) {
      this.study.fail(e);
    } finally {
      this.pending.set('');
      this.saved.reload();
    }
  }
  download(s?: Section) {
    return this.update(
      s && this.bySection() ? 'Скачиваем раздел…' : 'Скачиваем учебник…',
      async () => {
        if (s) {
          await this.books.download(s);
          return;
        }
        for (const section of sections) {
          if ((await this.books.download(section)) === 'book') break;
          this.saved.reload();
        }
      },
    );
  }
  clear(s?: Section) {
    const target = s ? `раздел «${s.title}»` : 'офлайн-копию учебника';
    if (confirm(`Удалить ${target} из кэша этого браузера?\n\n${this.preserved()}`))
      void this.update('Удаляем из кэша…', () => (s ? this.books.remove(s) : this.books.clear()));
  }
}
