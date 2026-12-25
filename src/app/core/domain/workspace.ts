import { canTeach, type Group, type Profile } from './cloud';
import type { QuestionThread } from './questions';

export type Mode = 'student' | 'teacher' | 'admin';
export const groupMode = { student: 'learn', teacher: 'teach', admin: 'all' } as const;
export const homeUrl = { student: '/?mode=learn', teacher: '/group?mode=teach', admin: '/admin' };

export function availableModes(user: Profile | null): Mode[] {
  if (!canTeach(user)) return ['student'];
  return user?.admin ? ['student', 'teacher', 'admin'] : ['student', 'teacher'];
}

export function preferredMode(modes: Mode[], saved: unknown): Mode {
  return modes.find((mode) => mode === saved) ?? modes[modes.length - 1];
}

export function groupsFor(mode: Mode, user: Profile | null, groups: Group[]) {
  if (!user || !availableModes(user).includes(mode)) return [];
  if (mode === 'admin') return groups;
  return groups.filter((g) =>
    mode === 'teacher' ? g.teacher === user.id : g.members.some((m) => m.id === user.id),
  );
}

export function questionMode(thread: QuestionThread): Mode {
  return thread.role === 'teacher' ? 'teacher' : 'student';
}

export function routeMode(
  page: string,
  params: URLSearchParams,
  current: Mode,
  allowed: Mode[],
): Mode {
  if (page === 'card-reviews') return 'teacher';
  if (page === 'admin') return 'admin';
  if (page === 'mine' || page === 'assignment') return 'student';
  if (page === 'exercise') return current === 'teacher' ? 'teacher' : 'student';
  if (page === 'words' && params.get('lesson') === '-1') return 'student';
  if (page === 'train') {
    if (['custom', 'fav'].includes(params.get('lesson') ?? '')) return 'student';
    return current === 'teacher' && !params.has('assignment') ? 'teacher' : 'student';
  }
  if (page === 'questions') return current === 'admin' ? 'student' : current;
  if (page === '' && params.get('mode') === 'learn') return 'student';
  if (page === 'group') {
    if (params.has('learn') || params.get('mode') === 'learn') return 'student';
    if (params.has('teach') || params.get('mode') === 'teach') return 'teacher';
    if (params.get('mode') === 'all') return 'admin';
    // Older links from the administrator's directory only specified a group.
    if (params.has('group') && allowed.includes('admin')) return 'admin';
  }
  return current;
}
