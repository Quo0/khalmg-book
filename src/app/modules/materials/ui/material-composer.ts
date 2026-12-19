import { Workspace, watchDraft } from '../../../core/application/workspace';
import { Component, computed, inject, input, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StudyService } from '../../../core/application/study.service';
import { canPublish, Group } from '../../../core/domain/cloud';
import { lessons } from '../../books/domain/book';
import { Player } from '../application/player';
import { VoiceRecorder } from '../application/voice-recorder';
import { fileError, linkPreview, maxBytes } from '../domain/material';

@Component({
  selector: 'kb-material-composer',
  imports: [FormsModule],
  providers: [VoiceRecorder],
  template: `
    @if (!open()) {
      <button class="outline" (click)="open.set(true)">
        <i aria-hidden="true" class="pi pi-plus"></i>Добавить материал
      </button>
    } @else {
      <div class="stack editor">
        <div class="bar">
          <h3>Добавить материал</h3>
          <button class="icon" aria-label="Закрыть форму" [disabled]="saving()" (click)="close()">
            <i aria-hidden="true" class="pi pi-times"></i>
          </button>
        </div>
        <small
          >Группа «{{ group().title }}»
          @if (lesson()) {
            · Урок {{ lesson() }}
          }
        </small>
        @if (!lesson()) {
          <select
            aria-label="Урок для материала"
            [(ngModel)]="number"
            [disabled]="saving() || recorder.busy()"
          >
            @for (l of lessons; track l.id) {
              <option [ngValue]="l.lesson">Урок {{ l.lesson }} · {{ l.title }}</option>
            }
          </select>
        }
        <div class="tabs">
          @for (option of options; track option.id) {
            <button
              [class.active]="mode() === option.id"
              [attr.aria-pressed]="mode() === option.id"
              [disabled]="saving() || recorder.busy() || (mode() === 'voice' && !!file())"
              (click)="switchTo(option.id)"
            >
              <i aria-hidden="true" [class]="'pi ' + option.icon"></i> {{ option.name }}
            </button>
          }
        </div>
        @if (mode() === 'link') {
          <label
            >Ссылка
            <input
              type="url"
              placeholder="https://…"
              [disabled]="saving()"
              [(ngModel)]="link"
              (ngModelChange)="error.set('')"
            />
          </label>
          @if (preview(); as info) {
            <small
              >{{ info.source }} ·
              {{
                info.kind === 'link' ? 'Откроется в новой вкладке' : 'Можно открыть прямо в уроке'
              }}</small
            >
          } @else {
            <small>{{
              link()
                ? 'Укажите полную ссылку с https://'
                : 'YouTube, Rutube, Vimeo или прямая ссылка на файл'
            }}</small>
          }
        } @else if (mode() === 'file') {
          <input
            #picker
            hidden
            type="file"
            accept="image/png,image/webp,image/jpeg,audio/*,application/pdf"
            (change)="choose(picker.files?.[0]); picker.value = ''"
          />
          <button class="outline" [disabled]="saving()" (click)="picker.click()">
            <i aria-hidden="true" class="pi pi-upload"></i
            >{{ file() ? 'Заменить файл' : 'Выбрать файл' }}
          </button>
          <small>{{ file()?.name || 'JPEG, PNG, WebP, PDF или аудио · меньше 32 МиБ' }}</small>
        } @else {
          @switch (recorder.phase()) {
            @case ('requesting') {
              <small role="status">Разрешите доступ к микрофону в браузере.</small>
            }
            @case ('recording') {
              <div class="bar wrap">
                <b class="live"
                  ><i aria-hidden="true" class="pi pi-circle-fill"></i> {{ time() }}</b
                >
                <button class="primary" (click)="recorder.stop()">
                  <i aria-hidden="true" class="pi pi-stop"></i>Остановить запись
                </button>
              </div>
            }
            @case ('finishing') {
              <small role="status">Готовим запись…</small>
            }
            @default {
              @if (!file()) {
                <button class="action" (click)="record()">
                  <i aria-hidden="true" class="pi pi-microphone"></i>Начать запись
                </button>
                <small
                  >Сначала вы сможете прослушать запись. Её услышит группа только после
                  публикации.</small
                >
              }
            }
          }
        }
        @if (draftUrl(); as url) {
          @if (file()?.type?.startsWith('image/')) {
            <img [src]="url" alt="Фото для публикации" />
          } @else {
            <audio
              controls
              [src]="url"
              (play)="player.stop()"
              aria-label="Прослушать черновик"
            ></audio>
          }
          @if (mode() === 'voice') {
            <div class="bar wrap">
              <button class="link" [disabled]="saving()" (click)="record()">Перезаписать</button>
              <button class="link" [disabled]="saving()" (click)="choose()">
                Удалить черновик
              </button>
            </div>
          }
        }
        <label
          >Название
          <input
            maxlength="160"
            [placeholder]="suggestion()"
            [(ngModel)]="title"
            [disabled]="saving()"
          />
        </label>
        @if (error()) {
          <p role="alert">{{ error() }}</p>
        }
        @if (!study.online()) {
          <small>Для публикации подключитесь к интернету.</small>
        }
        <div class="bar wrap">
          <button
            class="primary grow"
            [disabled]="saving() || recorder.busy() || !study.online() || !(file() || preview())"
            (click)="publish()"
          >
            {{ saving() ? 'Публикуем…' : 'Опубликовать' }}
          </button>
          <button class="outline" [disabled]="saving()" (click)="close()">Отмена</button>
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .editor {
      max-width: 640px;
    }
    .editor h3 {
      overflow-wrap: anywhere;
    }
    .editor small {
      margin-top: -8px;
    }
    .live,
    [role='alert'] {
      color: var(--accent);
    }
    .live {
      font-variant-numeric: tabular-nums;
    }
    img,
    audio {
      width: 100%;
      min-width: 0;
    }
    img {
      max-height: 280px;
      object-fit: contain;
      border-radius: 12px;
      background: var(--bg);
    }
  `,
})
export class MaterialComposer implements OnDestroy {
  constructor() {
    watchDraft(
      () => !!(this.recorder.busy() || this.file() || this.link().trim() || this.title.trim()),
    );
  }

  readonly group = input.required<Group>();
  readonly lesson = input<number>();
  private readonly workspace = inject(Workspace);
  readonly study = inject(StudyService);
  readonly recorder = inject(VoiceRecorder);
  readonly player = inject(Player);
  readonly lessons = lessons;
  readonly options = [
    { id: 'file', name: 'Файл', icon: 'pi-paperclip' },
    { id: 'link', name: 'Ссылка', icon: 'pi-link' },
    { id: 'voice', name: 'Запись', icon: 'pi-microphone' },
  ] as const;
  readonly mode = signal<'file' | 'link' | 'voice'>('file');
  readonly number = signal(1);
  readonly open = signal(false);
  readonly file = signal<File | undefined>(undefined);
  readonly draftUrl = signal('');
  readonly link = signal('');
  readonly preview = computed(() =>
    this.mode() === 'link' ? linkPreview(this.link().trim()) : null,
  );
  readonly suggestion = computed(() =>
    this.mode() === 'voice'
      ? 'Запись к уроку ' + (this.lesson() ?? this.number())
      : this.file()?.name || this.preview()?.source || 'Например, произношение слов',
  );
  readonly error = signal('');
  readonly saving = signal(false);
  readonly time = computed(
    () =>
      Math.floor(this.recorder.seconds() / 60) +
      ':' +
      String(this.recorder.seconds() % 60).padStart(2, '0'),
  );
  title = '';

  switchTo(mode: 'file' | 'link' | 'voice') {
    if (this.mode() === mode) return;
    this.mode.set(mode);
    this.choose();
  }
  choose(file?: File) {
    if (this.draftUrl()) URL.revokeObjectURL(this.draftUrl());
    this.draftUrl.set('');
    this.error.set(file ? fileError(file) : '');
    this.file.set(this.error() ? undefined : file);
    if (file && !this.error() && /^(audio|image)\//.test(file.type))
      this.draftUrl.set(URL.createObjectURL(file));
  }
  async record() {
    this.choose();
    this.player.stop();
    try {
      const file = await this.recorder.start(maxBytes);
      if (file) this.choose(file);
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
  async publish() {
    const group = this.group(),
      lesson = this.lesson() ?? this.number();
    const file = this.file(),
      url = this.preview()?.url ?? '';
    if (
      this.saving() ||
      !this.workspace.teacher() ||
      !this.workspace.groups().some((g) => g.id === group.id) ||
      !canPublish(this.study.user(), group) ||
      !(file || url) ||
      this.recorder.busy()
    )
      return;
    this.saving.set(true);
    this.error.set('');
    const id = crypto.randomUUID();
    try {
      await this.study.groups.attach(
        {
          group: group.id,
          lesson,
          id,
          url,
          title: this.title.trim() || this.suggestion(),
          path: file ? 'groups/' + group.id + '/' + id : '',
          mime: file?.type ?? '',
        },
        file,
      );
      this.close();
      this.study.flash('Опубликовано · Урок ' + lesson + ' · ' + group.title);
      await this.study.sync();
    } catch {
      this.error.set('Не удалось опубликовать. Проверьте подключение и доступ к группе.');
    } finally {
      this.saving.set(false);
    }
  }
  close() {
    this.recorder.cancel();
    this.choose();
    this.title = '';
    this.link.set('');
    this.open.set(false);
    this.mode.set('file');
  }
  ngOnDestroy() {
    if (this.draftUrl()) URL.revokeObjectURL(this.draftUrl());
  }
}
