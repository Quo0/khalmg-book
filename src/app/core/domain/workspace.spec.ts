import { describe, expect, it } from 'vitest';
import type { Group, Profile } from './cloud';
import { availableModes, groupsFor, preferredMode, routeMode } from './workspace';

const student: Profile = {
  id: 'alice',
  name: 'Алиса',
  teacher: false,
  admin: false,
  local: false,
  status: 'active',
};
const teacher = { ...student, teacher: true };
const admin = { ...student, admin: true };
const groups: Group[] = [
  { id: 'a', title: 'А', teacher: 'alice', members: [] },
  { id: 'b', title: 'Б', teacher: 'bob', members: [student] },
  { id: 'c', title: 'В', teacher: 'bob', members: [] },
];

describe('Кабинеты', () => {
  it('проверяет сохранённый выбор по текущим правам', () => {
    expect(availableModes(admin)).toEqual(['student', 'teacher', 'admin']);
    expect(preferredMode(availableModes(admin), null)).toBe('admin');
    expect(preferredMode(availableModes(teacher), 'admin')).toBe('teacher');
    expect(preferredMode(availableModes(teacher), 'student')).toBe('student');
    for (const profile of [
      null,
      student,
      { ...admin, local: true },
      { ...teacher, status: 'blocked' as const },
    ]) {
      expect(availableModes(profile)).toEqual(['student']);
    }
  });
  it('отделяет членство от преподавания, в том числе для владельца', () => {
    for (const user of [teacher, admin]) {
      expect(groupsFor('student', user, groups)).toEqual([groups[1]]);
      expect(groupsFor('teacher', user, groups)).toEqual([groups[0]]);
    }
    expect(groupsFor('admin', admin, groups)).toEqual(groups);
    expect(groupsFor('teacher', student, groups)).toEqual([]);
    expect(groupsFor('admin', teacher, groups)).toEqual([]);
  });
  it('понимает старые ссылки и отличает просмотр карточек от задания', () => {
    const resolve = (page: string, query: string) =>
      routeMode(page, new URLSearchParams(query), 'teacher', availableModes(admin));
    expect(resolve('group', 'learn=true&group=b')).toBe('student');
    expect(resolve('group', 'mode=learn')).toBe('student');
    expect(resolve('group', 'teach=1&group=a')).toBe('teacher');
    expect(resolve('group', 'group=b')).toBe('admin');
    expect(resolve('group', 'mode=all')).toBe('admin');
    expect(resolve('train', 'mode=quiz&lesson=1')).toBe('teacher');
    expect(resolve('train', 'mode=grammar')).toBe('teacher');
    expect(resolve('exercise', '')).toBe('teacher');
    expect(routeMode('exercise', new URLSearchParams(), 'student', ['student', 'teacher'])).toBe(
      'student',
    );
    expect(resolve('train', 'lesson=fav')).toBe('student');
    expect(resolve('train', 'lesson=custom')).toBe('student');
    expect(resolve('words', 'lesson=-1')).toBe('student');
    expect(resolve('train', 'assignment=x&group=b')).toBe('student');
    expect(resolve('assignment', '')).toBe('student');
  });
});
