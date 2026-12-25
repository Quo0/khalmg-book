export interface AudioMark {
  time: number;
  title: string;
  system: boolean;
}

export function clockTime(seconds: number) {
  return Number.isFinite(seconds)
    ? Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
    : '—';
}

export function markKey(track: string, time: number) {
  return 'mark:' + track + ':' + time;
}

export function personalMarks(fields: Record<string, string>, track: string): AudioMark[] {
  const prefix = 'mark:' + track + ':';
  const marks: AudioMark[] = [];
  for (const [key, value] of Object.entries(fields)) {
    if (!value || !key.startsWith(prefix)) continue;
    const suffix = key.slice(prefix.length);
    if (!/^(0|[1-9]\d*)$/.test(suffix) || !Number.isSafeInteger(+suffix)) continue;
    // В первых версиях значение «1» означало метку без подписи.
    const title = value.startsWith('title:') ? value.slice(6) : '';
    marks.push({ time: +suffix, title, system: false });
  }
  return marks.sort((a, b) => a.time - b.time);
}

export function systemMarks(
  cues: { time: number; title: string; draft: boolean; system?: boolean }[],
  duration: number,
): AudioMark[] {
  return cues
    .filter(
      (cue) =>
        cue.system === true &&
        cue.draft === false &&
        Number.isFinite(cue.time) &&
        cue.time >= 0 &&
        cue.time < duration &&
        typeof cue.title === 'string' &&
        cue.title.trim(),
    )
    .map(({ time, title }) => ({ time, title: title.trim(), system: true }));
}

export interface MarkDraft {
  time: string;
  title: string;
}

export function parseTime(input: string, duration: number) {
  const parts = /^(\d+):([0-5]\d)$/.exec(input.trim());
  if (!parts) throw Error('Введите время в формате мин:сек, например 0:48.');
  const time = +parts[1] * 60 + +parts[2];
  if (time >= duration) throw Error('Метка должна быть раньше конца записи.');
  return time;
}

// Сравниваем по секундам, чтобы обмен двух меток местами не потерял одну из них.
export function markChanges(
  before: AudioMark[],
  draft: MarkDraft[],
  duration: number,
): Map<number, string> {
  const previous = new Map(before.filter((m) => !m.system).map((m) => [m.time, m.title]));
  const changes = new Map<number, string>();
  const used = new Set<number>();
  for (const row of draft) {
    const time = parseTime(row.time, duration);
    if (used.has(time)) throw Error('На ' + clockTime(time) + ' уже есть личная метка.');
    used.add(time);
    const title = row.title.trim();
    if (previous.get(time) !== title) changes.set(time, title ? 'title:' + title : '1');
  }
  for (const time of previous.keys()) {
    if (!used.has(time)) changes.set(time, '');
  }
  return changes;
}
