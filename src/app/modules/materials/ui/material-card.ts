import { Component, computed, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { StudyService } from '../../../core/application/study.service';
import { FileStorage, Material } from '../../../core/domain/cloud';
import { Player } from '../application/player';
import { AttachmentDocument, AttachmentPdf } from '../domain/attachment-pdf';
import { linkPreview, materialKind, materialTypes } from '../domain/material';

@Component({
  selector: 'kb-material-card',
  imports: [RouterLink],
  templateUrl: './material-card.html',
  styleUrl: './material-card.scss',
})
export class MaterialCard implements OnInit {
  readonly item = input.required<Material>();
  readonly groupName = input<string>();
  private readonly storage = inject(FileStorage);
  private readonly renderer = inject(AttachmentPdf);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly study = inject(StudyService);
  private readonly destroy = inject(DestroyRef);
  readonly player = inject(Player);
  readonly kind = computed(() => materialKind(this.item()));
  readonly type = computed(() => materialTypes[this.kind()]);
  readonly link = computed(() => (this.item().path ? null : linkPreview(this.item().url)));
  private readonly playerUrl = computed(() => this.link()?.embed);
  readonly embed = computed(() => {
    // linkPreview constructs the entire URL from a fixed provider and a validated video ID.
    const url = this.playerUrl();
    return url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
  });
  readonly playing = computed(
    () => this.player.key() === this.player.materialKey(this.item()) && this.player.playing(),
  );
  readonly external = signal(false);
  readonly busy = signal(false);
  readonly failed = signal(false);
  readonly photo = signal('');
  private blob?: Blob;
  private pdf?: AttachmentDocument;
  readonly page = signal(0);
  readonly total = signal(0);
  readonly raster = signal('');

  ngOnInit() {
    this.destroy.onDestroy(() => {
      if (this.photo()) URL.revokeObjectURL(this.photo());
      this.pdf?.close();
    });
    if (this.item().path && this.kind() === 'image') void this.loadPhoto();
  }

  private async file() {
    return (this.blob ??= await this.storage.get(this.item().path));
  }

  async loadPhoto() {
    this.failed.set(false);
    try {
      const file = await this.file();
      if (this.destroy.destroyed) return;
      if (this.photo()) URL.revokeObjectURL(this.photo());
      this.photo.set(URL.createObjectURL(file));
    } catch {
      this.failed.set(true);
    }
  }

  closePreview() {
    this.pdf?.close();
    this.pdf = undefined;
    this.raster.set('');
    this.total.set(0);
    this.page.set(0);
  }

  async showPage(number: number, viewer: HTMLDialogElement) {
    this.busy.set(true);
    this.failed.set(false);
    try {
      if (!this.pdf) {
        const pdf = await this.renderer.open(await this.file());
        if (this.destroy.destroyed || !viewer.open) return pdf.close();
        this.pdf = pdf;
        this.total.set(pdf.pages);
      }
      const raster = await this.pdf.page(number);
      if (viewer.open) {
        this.raster.set(raster);
        this.page.set(number);
      }
    } catch {
      this.failed.set(true);
    } finally {
      this.busy.set(false);
    }
  }

  async listen() {
    this.busy.set(true);
    try {
      await this.player.material(this.item());
    } catch {
      this.study.flash('Не удалось воспроизвести запись. Можно скачать файл.');
    } finally {
      this.busy.set(false);
    }
  }

  async download() {
    this.busy.set(true);
    try {
      const file = await this.file();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      const ext = this.item().mime?.split(';')[0].split('/')[1];
      const suffix = ext === 'mp4' ? 'm4a' : ext === 'mpeg' ? 'mp3' : ext;
      a.download =
        this.item().title + (!suffix || /\.\w{2,5}$/.test(this.item().title) ? '' : '.' + suffix);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch {
      this.study.flash('Не удалось скачать файл. Проверьте подключение и доступ к группе.');
    } finally {
      this.busy.set(false);
    }
  }

  toggleExternal() {
    if (!this.external()) this.player.stop();
    this.failed.set(false);
    this.external.update((value) => !value);
  }
}
