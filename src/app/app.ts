import { AppUpdates } from './core/application/app-updates';
import { TeacherHelp } from './core/application/teacher-help';
import { TeacherHelpDialog } from './core/ui/teacher-help';
import { Settings } from './modules/settings/ui/settings';
import { Access, invitationToken } from './modules/groups/ui/access';
import { Workspace } from './core/application/workspace';
import { Player } from './modules/materials/application/player';
import { Component, effect, ElementRef, inject, viewChild } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { TourHint } from './core/ui/tour-hint';
import { TeacherTour } from './core/application/teacher-tour';
import { StudyService } from './core/application/study.service';
import { AppHeader } from './core/ui/app-header';
import { AudioPanel } from './modules/materials/ui/audio';
@Component({
  selector: 'app-root',
  host: { '(window:hashchange)': 'openInvitation()' },
  imports: [RouterOutlet, AppHeader, AudioPanel, Access, Settings, TeacherHelpDialog, TourHint],
  templateUrl: './app.html',
})
export class App {
  readonly help = inject(TeacherHelp);
  readonly tour = inject(TeacherTour);
  private readonly router = inject(Router);
  inGroups() {
    return (
      this.router.lastSuccessfulNavigation()?.finalUrl?.root.children['primary']?.segments[0]
        ?.path === 'group'
    );
  }
  private readonly helpError = viewChild<ElementRef<HTMLDialogElement>>('helpError');
  study = inject(StudyService);
  theme = localStorage.getItem('kb-theme') || 'system';
  settings = false;
  updates = inject(AppUpdates);
  readonly player = inject(Player);
  token = invitationToken();
  openInvitation() {
    // Following another /group#invite=... in the same tab only changes the fragment.
    const next = new URLSearchParams(location.hash.slice(1)).get('invite');
    if (next && next !== this.token) location.reload();
  }
  constructor() {
    const workspace = inject(Workspace);
    effect(() => this.helpError()?.nativeElement.showModal());
    effect(() => {
      workspace.mode();
      this.player.stop();
    });
    document.documentElement.dataset['theme'] = this.theme;
  }
  changeTheme(theme: string) {
    this.theme = theme;
    document.documentElement.dataset['theme'] = theme;
    localStorage.setItem('kb-theme', theme);
  }
}
