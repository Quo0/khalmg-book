import { computed, effect, inject, Injectable } from '@angular/core';
import { StudyService } from '../../../core/application/study.service';
import { Player } from '../../materials/application/player';
import { audioByWord, publicationGroups, wordAudioPath } from '../domain/word-audio';

@Injectable({ providedIn: 'root' })
export class CardAudio {
  private study = inject(StudyService);
  private player = inject(Player);
  readonly teaching = computed(() =>
    publicationGroups(this.study.user(), this.study.classroom().groups),
  );

  constructor() {
    // Keep local files separate. Drop superseded takes and recordings of groups we left.
    effect(() => {
      const current = this.study.classroom().wordAudio;
      if (!current) return;
      const active = new Set(current.map(wordAudioPath));
      const obsolete = [...this.player.cachedWords()].filter((path) => !active.has(path));
      if (obsolete.length)
        void this.player
          .removePronunciations(obsolete)
          .catch(() => this.study.flash('Не удалось очистить старые записи'));
    });
  }

  recordings(group?: string) {
    return audioByWord(
      this.study.user(),
      this.study.classroom(),
      group,
      this.study.online() ? undefined : this.player.cachedWords(),
    );
  }

  personalKey(word: string) {
    return 'Аудиокарточка · ' + word;
  }

  personal(group?: string) {
    return new Set(group && group !== 'local' ? [] : this.player.names());
  }
}
