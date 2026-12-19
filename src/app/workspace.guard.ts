import { inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { StudyService } from './core/application/study.service';
import { QuestionsService } from './core/application/questions.service';
import { Workspace } from './core/application/workspace';
import { homeUrl, questionMode, routeMode } from './core/domain/workspace';
import { invitationToken } from './modules/groups/ui/access';

export const workspaceGuard: CanActivateFn = async (route) => {
  const router = inject(Router);
  const study = inject(StudyService);
  const workspace = inject(Workspace);
  const questions = inject(QuestionsService);
  const nav = router.currentNavigation();
  if (route.routeConfig?.path === 'group' && invitationToken()) return true;
  if (!study.ready()) await firstValueFrom(toObservable(study.ready).pipe(filter(Boolean)));
  if (!study.user()) return true;

  const page = route.url[0]?.path ?? '';
  const params = new URLSearchParams(route.queryParams);
  const modes = workspace.modes();
  let next = routeMode(page, params, workspace.enteringMode(), modes);
  if (page === 'questions' && route.params['id']) {
    const find = () => questions.threads().find((q) => q.id === route.params['id']);
    if (!find() && study.online()) await questions.refresh();
    const thread = find();
    if (thread) next = questionMode(thread);
  }
  if (router.currentNavigation() !== nav) return false;
  if (!modes.includes(next)) {
    if (page === 'group') next = 'student';
    else
      return new RedirectCommand(router.parseUrl(homeUrl[workspace.mode()]), { replaceUrl: true });
  }
  if (!page && next !== 'student')
    return new RedirectCommand(router.parseUrl(homeUrl[next]), { replaceUrl: true });
  // Сохранённые ссылки «Сегодня» раньше открывали общий список группы.
  if (page === 'group' && next === 'student' && params.get('assignment') && params.get('group')) {
    return new RedirectCommand(
      router.createUrlTree(['/assignment', params.get('group'), params.get('assignment')]),
      { replaceUrl: true },
    );
  }
  if (!workspace.canSwitch(next)) return false;
  if (next === 'teacher' && workspace.teacher() && router.url.split('?')[0] === '/group') {
    const from = router.parseUrl(router.url).queryParamMap;
    if (
      (page !== 'group' ||
        from.get('group') !== params.get('group') ||
        from.get('view') !== params.get('view')) &&
      !workspace.canLeaveGroup()
    )
      return false;
  }
  // Restore the context of shared pages (e.g. the book) on Back and Forward.
  if (nav && modes.length > 1) nav.extras.state = { ...nav.extras.state, kbMode: next };
  return true;
};
