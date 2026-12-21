import {
  canPublish,
  canTeach,
  Classroom,
  Group,
  Profile,
  WordAudio,
} from '../../../core/domain/cloud';

export function publicationGroups(user: Profile | null, groups: Group[]) {
  return groups.filter((g) => g.teacher === user?.id && canPublish(user, g));
}

export function wordAudioPath(take: Omit<WordAudio, 'name' | 'publishedAt'>) {
  if (take.source === 'book') return ['bookAudio', take.word, take.id].join('/');
  return ['wordAudio', take.group, take.word, take.author, take.id].join('/');
}

export function audioByWord(
  user: Profile | null,
  classroom: Classroom,
  assignmentGroup?: string,
  cached?: ReadonlySet<string>,
) {
  const result = new Map<string, WordAudio[]>();
  if (!user || user.local || user.status !== 'active') return result;
  const groups = new Set(
    classroom.groups
      .filter((g) => !assignmentGroup || g.id === assignmentGroup)
      .filter(
        (g) =>
          g.members.some((m) => m.id === user.id) || (g.teacher === user.id && canTeach(user, g)),
      )
      .map((g) => g.id),
  );
  // Choose within the assignment first. One take can be published to several groups.
  for (const take of classroom.wordAudio ?? []) {
    if (!groups.has(take.group) || (cached && !cached.has(wordAudioPath(take)))) continue;
    const list = result.get(take.word) ?? [];
    const index = list.findIndex((existing) => existing.author === take.author);
    if (index < 0) list.push(take);
    else if (list[index].publishedAt < take.publishedAt) list[index] = take;
    result.set(take.word, list);
  }
  for (const list of result.values()) list.sort((a, b) => b.publishedAt - a.publishedAt);
  for (const take of classroom.bookAudio ?? []) {
    if (take.source === 'book' && (!cached || cached.has(wordAudioPath(take))))
      result.set(take.word, [take, ...(result.get(take.word) ?? [])]);
  }
  return result;
}
