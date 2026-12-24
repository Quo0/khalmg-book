import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  isDevMode,
  inject,
  provideAppInitializer,
  Provider,
  provideZonelessChangeDetection,
} from '@angular/core';
import {
  provideRouter,
  withInMemoryScrolling,
  withRouterConfig,
  withViewTransitions,
} from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { routes } from './app.routes';
import {
  ActiveProfile,
  AuthRepository,
  FileStorage,
  GroupsRepository,
  RemoteReviewsRepository,
} from './core/domain/cloud';
import { Journal, StudyScheduler } from './modules/training/domain/study';
import { UpdateDriver } from './core/domain/pwa';
import { InstallationDriver } from './core/domain/installation';
import { AngularUpdates } from './infrastructure/updates';
import { AngularOfflineShell } from './modules/books/infrastructure/offline';
import { BookRepository, DocumentRenderer, OfflineShell } from './modules/books/domain/book';
import { AttachmentPdf } from './modules/materials/domain/attachment-pdf';
import { AttachmentPdfRenderer } from './modules/materials/infrastructure/attachment-pdf';
import { FsrsScheduler } from './modules/training/infrastructure/fsrs';
import { DexieJournal } from './infrastructure/local';
import { QuestionOutbox } from './core/domain/questions';
import { DexieQuestionOutbox } from './infrastructure/question-outbox';
import { WrittenDrafts } from './core/domain/written-work';
import { DexieWrittenDrafts } from './infrastructure/written-drafts';
import { CachedBookRepository, PdfRenderer } from './modules/books/infrastructure/pdf';
import { LocalProfile, DisabledCloud } from './infrastructure/standalone';
export async function appConfig(installation: InstallationDriver): Promise<ApplicationConfig> {
  const response = await fetch('/config.json');
  if (!response.ok) throw Error('Отсутствует config.json');
  const config = await response.json();
  const services: Provider[] = config.firebase
    ? (await import('./infrastructure/firebase')).firebaseProviders(config)
    : [
        { provide: AuthRepository, useClass: LocalProfile },
        ...[RemoteReviewsRepository, GroupsRepository, FileStorage].map((provide) => ({
          provide,
          useClass: DisabledCloud,
        })),
      ];
  return {
    providers: [
      provideBrowserGlobalErrorListeners(),
      provideZonelessChangeDetection(),
      ActiveProfile,
      provideRouter(
        routes,
        withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
        withRouterConfig({ onSameUrlNavigation: 'reload' }),
        withViewTransitions({
          skipInitialTransition: true,
          onViewTransitionCreated: ({ transition, from, to }) => {
            if (
              matchMedia('(prefers-reduced-motion: reduce)').matches ||
              from.firstChild?.routeConfig === to.firstChild?.routeConfig
            )
              transition.skipTransition();
          },
        }),
      ),
      provideServiceWorker('ngsw-worker.js', {
        enabled: !isDevMode(),
        registrationStrategy: 'registerWhenStable:2000',
        updateViaCache: 'none',
      }),
      { provide: StudyScheduler, useClass: FsrsScheduler },
      { provide: Journal, useClass: DexieJournal },
      { provide: QuestionOutbox, useFactory: () => new DexieQuestionOutbox() },
      { provide: WrittenDrafts, useFactory: () => new DexieWrittenDrafts() },
      { provide: BookRepository, useClass: CachedBookRepository },
      { provide: UpdateDriver, useClass: AngularUpdates },
      { provide: InstallationDriver, useValue: installation },
      { provide: OfflineShell, useClass: AngularOfflineShell },
      provideAppInitializer(() => {
        const shell = inject(OfflineShell);
        const prepare = () => {
          void shell.ready();
        };
        prepare();
        window.addEventListener('online', prepare);
      }),
      { provide: DocumentRenderer, useClass: PdfRenderer },
      { provide: AttachmentPdf, useClass: AttachmentPdfRenderer },
      ...services,
    ],
  };
}
