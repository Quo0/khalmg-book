import { Routes } from '@angular/router';
import { Home } from './modules/dashboard/ui/home';
import { workspaceGuard } from './workspace.guard';
import { grammarLessons } from './modules/books/domain/grammar-index';
const pages: Routes = [
  { path: '', component: Home },
  {
    path: 'book',
    loadComponent: () => import('./modules/books/ui/library').then((m) => m.Library),
  },
  {
    path: 'lesson/:id',
    loadComponent: () => import('./modules/books/ui/library').then((m) => m.Lesson),
  },
  {
    path: 'downloads',
    loadComponent: () => import('./modules/books/ui/library').then((m) => m.DownloadPage),
  },
  {
    path: 'read/:page',
    loadComponent: () => import('./modules/books/ui/reader').then((m) => m.Reader),
  },
  { path: 'words', loadComponent: () => import('./modules/books/ui/words').then((m) => m.Words) },
  {
    path: 'exercise',
    loadComponent: () => import('./modules/books/ui/exercise').then((m) => m.Exercise),
  },
  ...Array.from(grammarLessons, ([lesson, load]) => ({
    path: 'exercise/' + lesson,
    loadComponent: () =>
      import('./modules/books/ui/grammar-practice').then((m) => m.GrammarPractice),
    resolve: { practice: async () => (await load()).default },
  })),
  {
    path: 'train',
    loadComponent: () => import('./modules/training/ui/training').then((m) => m.Training),
    loadChildren: () => import('./modules/training/ui/session').then((m) => m.sessions),
  },
  {
    path: 'card-reviews',
    loadComponent: () => import('./modules/review/ui/review-queue').then((m) => m.ReviewQueue),
  },
  { path: 'mine', loadComponent: () => import('./modules/materials/ui/mine').then((m) => m.Mine) },
  {
    path: 'questions',
    loadComponent: () =>
      import('./modules/questions/ui/question-list').then((m) => m.QuestionsInbox),
  },
  {
    path: 'questions/:id',
    loadComponent: () =>
      import('./modules/questions/ui/discussion').then((m) => m.QuestionDiscussion),
  },
  {
    path: 'materials',
    loadComponent: () => import('./modules/materials/ui/materials').then((m) => m.MaterialsPage),
  },
  {
    path: 'assignment/:group/:id',
    loadComponent: () =>
      import('./modules/groups/ui/student-assignment').then((m) => m.StudentAssignment),
  },
  {
    path: 'group',
    loadComponent: () => import('./modules/groups/ui/group').then((m) => m.GroupPage),
  },
  {
    path: 'admin',
    loadComponent: () => import('./modules/groups/ui/admin').then((m) => m.AdminPage),
  },
  { path: '**', redirectTo: '' },
];
export const routes: Routes = pages.map((route) =>
  route.redirectTo !== undefined
    ? route
    : {
        ...route,
        canActivate: [workspaceGuard],
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
      },
);
