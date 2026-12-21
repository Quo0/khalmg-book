import { expect, it } from 'vitest';
import { emptyClass, Group, localProfile, Profile, WordAudio } from '../../../core/domain/cloud';
import { audioByWord, publicationGroups, wordAudioPath } from './word-audio';

const user: Profile = {
  id: 'me',
  name: 'Анна',
  teacher: true,
  admin: true,
  status: 'active',
  local: false,
};
const groups: Group[] = [
  { id: 'a', title: 'А', teacher: 'me', members: [] },
  { id: 'b', title: 'Б', teacher: 'me', members: [] },
  { id: 'c', title: 'В', teacher: 'two', members: [user] },
  { id: 'd', title: 'Г', teacher: 'other', members: [] },
];
const take: WordAudio = {
  group: 'a',
  word: 'p1-1-3',
  id: 'first',
  author: 'me',
  name: 'Анна',
  publishedAt: 1,
};
const classroom = {
  ...emptyClass(),
  groups,
  wordAudio: [
    take,
    { ...take, group: 'b' },
    { ...take, group: 'c', author: 'two', name: 'Бадма', id: 'second', publishedAt: 2 },
    { ...take, group: 'd', author: 'other', id: 'private' },
  ],
};

it('публикация доступна только в собственных группах преподавателя', () => {
  const ended = { ...groups[0], archivedAt: 1 };
  expect(publicationGroups(user, [ended])).toEqual([]);
  expect(audioByWord(user, { ...classroom, groups: [ended] }).get(take.word)).toEqual([take]);
  expect(publicationGroups(user, groups).map((g) => g.id)).toEqual(['a', 'b']);
  for (const profile of [
    null,
    localProfile,
    { ...user, status: 'blocked' as const },
    { ...user, admin: false, teacher: false },
  ])
    expect(publicationGroups(profile, groups)).toEqual([]);
});

it('одна публикация в двух группах звучит один раз, в задании доступна только его группа', () => {
  const rows = audioByWord(user, classroom).get(take.word)!;
  expect(rows.map((a) => a.name)).toEqual(['Бадма', 'Анна']);
  expect(audioByWord(user, classroom, 'b').get(take.word)).toEqual([{ ...take, group: 'b' }]);
  expect(audioByWord(user, classroom, 'd').size).toBe(0);
  expect(audioByWord(user, { ...classroom, groups: [] }).size).toBe(0);
  expect(audioByWord(user, { ...classroom, wordAudio: undefined }).size).toBe(0);
});

it('без сети доступны только сохранённые версии, замена не воспроизводит старый файл', () => {
  const saved = new Set([wordAudioPath(take)]);
  expect(audioByWord(user, classroom, undefined, saved).get(take.word)).toEqual([take]);
  expect(
    audioByWord(user, { ...classroom, wordAudio: [{ ...take, id: 'new' }] }, undefined, saved).size,
  ).toBe(0);
});
it('общий голос слышен во всех группах и не замещает того же преподавателя', () => {
  const book = { ...take, source: 'book' as const, group: '', id: 'approved' };
  const shared = { ...classroom, bookAudio: [book] };
  expect(wordAudioPath(book)).toBe('bookAudio/p1-1-3/approved');
  expect(audioByWord(user, shared, 'a').get(take.word)).toEqual([book, take]);
  expect(audioByWord(user, { ...shared, groups: [] }).get(take.word)).toEqual([book]);
  expect(
    audioByWord(user, shared, undefined, new Set([wordAudioPath(book)])).get(take.word),
  ).toEqual([book]);
  expect(audioByWord(localProfile, shared).size).toBe(0);
});
