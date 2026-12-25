import { computed, inject } from '@angular/core';
import tracks from '../../../../../public/audio/pkkya-1/index.json';
import { Player } from '../../materials/application/player';
import { Section } from '../domain/book';

export function injectLessonAudio(section: () => Section | undefined) {
  const player = inject(Player);
  return computed(() => {
    const current = section();
    if (!current?.lesson) return null;
    const track = tracks.find((item) => item.lesson === current.lesson);
    if (!track) return null;

    const active = player.key() === track.url;
    const action = playbackAction(track.lesson, active, !!player.title(), player.playing());
    const seconds = Math.round(track.duration);
    return {
      ...track,
      active,
      ...action,
      length: Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'),
      toggle: () => player.lesson(track.url, 'Урок ' + track.lesson + ' · ' + current.title),
    };
  });
}

function playbackAction(lesson: number, active: boolean, ready: boolean, playing: boolean) {
  if (!active)
    return { icon: 'pi pi-play', label: 'Слушать урок', title: 'Слушать урок ' + lesson };
  if (!ready)
    return {
      icon: 'pi pi-times',
      label: 'Отменить загрузку',
      title: 'Отменить загрузку аудио урока ' + lesson,
    };
  if (playing)
    return { icon: 'pi pi-pause', label: 'Пауза', title: 'Приостановить запись урока ' + lesson };
  return { icon: 'pi pi-play', label: 'Продолжить', title: 'Продолжить запись урока ' + lesson };
}
