import { Component, OnDestroy, signal } from '@angular/core';

@Component({
  selector: 'kb-review-files',
  template: `
    <input
      #picker
      type="file"
      hidden
      multiple
      accept="image/jpeg,image/png,image/webp,audio/*"
      (change)="add(picker)"
    />
    <button class="outline" type="button" [disabled]="items().length >= 5" (click)="picker.click()">
      <i class="pi pi-paperclip" aria-hidden="true"></i> Прикрепить файл
    </button>
    <small>До пяти фото или аудиозаписей, вместе меньше 32 МиБ. Скройте личные данные.</small>
    @for (f of items(); track f.url) {
      <div class="bar">
        @if (f.file.type.startsWith('image/')) {
          <img [src]="f.url" [alt]="f.file.name" />
        } @else {
          <audio [src]="f.url" controls></audio>
        }
        <small class="grow">{{ f.file.name }}</small>
        <button
          class="icon"
          [attr.aria-label]="'Убрать ' + f.file.name"
          type="button"
          (click)="remove(f.url)"
        >
          <i class="pi pi-times"></i>
        </button>
      </div>
    }
    @if (error()) {
      <small role="alert">{{ error() }}</small>
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: 8px;
        min-width: 0;
      }
      img {
        max-width: 35%;
        max-height: 100px;
        border-radius: 8px;
      }
      audio {
        width: 50%;
        min-width: 0;
      }
      small {
        min-width: 0;
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class ReviewFiles implements OnDestroy {
  readonly items = signal<{ file: File; url: string }[]>([]);
  readonly error = signal('');
  files() {
    return this.items().map((i) => i.file);
  }
  add(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = '';
    const all = [...this.files(), ...files];
    this.error.set('');
    if (all.length > 5 || all.reduce((sum, f) => sum + f.size, 0) >= 32 * 1024 * 1024)
      return this.error.set('Выберите до пяти файлов общим размером меньше 32 МиБ.');
    if (files.some((f) => !f.size || !/^image\/(jpeg|png|webp)$|^audio\//.test(f.type)))
      return this.error.set('Подойдут JPEG, PNG, WebP и аудиофайлы.');
    this.items.update((a) => [
      ...a,
      ...files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    ]);
  }
  remove(url: string) {
    URL.revokeObjectURL(url);
    this.items.update((a) => a.filter((i) => i.url !== url));
    this.error.set('');
  }
  reset() {
    for (const item of this.items()) URL.revokeObjectURL(item.url);
    this.items.set([]);
    this.error.set('');
  }
  ngOnDestroy() {
    this.reset();
  }
}
