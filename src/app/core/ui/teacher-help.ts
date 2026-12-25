import {
  AfterViewInit,
  Component,
  computed,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { marked } from 'marked';
import guide from '../../../../docs/teacher/index.md';
import { TeacherHelp } from '../application/teacher-help';
import { TourStart } from './tour-hint';
import { GuideArticle, GuideTopic, readGuide, searchGuide } from '../domain/teacher-guide';

const articles = readGuide(guide);
const find = (id?: string | null) => articles.find((a) => a.id === id);
const icons: Record<GuideTopic, string> = {
  start: 'compass',
  groups: 'users',
  invite: 'user-plus',
  assignment: 'file-edit',
  written: 'microphone',
  preview: 'eye',
  journal: 'chart-bar',
  changes: 'history',
  questions: 'comments',
  remarks: 'flag',
  materials: 'paperclip',
};

@Component({
  selector: 'kb-teacher-help',
  imports: [TourStart],
  templateUrl: './teacher-help.html',
  styleUrl: './teacher-help.scss',
  encapsulation: ViewEncapsulation.None,
})
export class TeacherHelpDialog implements AfterViewInit {
  readonly help = inject(TeacherHelp);
  readonly tourLaunched = output<void>();
  readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  readonly content = viewChild.required<ElementRef<HTMLElement>>('content');
  readonly search = viewChild.required<ElementRef<HTMLInputElement>>('search');
  readonly icons = icons;
  readonly query = signal('');
  readonly current = signal(find(this.help.request()?.topic));
  readonly results = computed(() => searchGuide(articles, this.query()));
  readonly html = computed(() => marked.parse(this.current()?.markdown ?? '', { async: false }));

  ngAfterViewInit() {
    this.panel().nativeElement.showModal();
  }

  closeForTour() {
    this.panel().nativeElement.close('tour');
    this.tourLaunched.emit();
  }

  filter(value: string) {
    this.query.set(value);
    this.current.set(undefined);
    this.content().nativeElement.scrollTop = 0;
  }

  show(article?: GuideArticle) {
    this.current.set(article);
    const area = this.content().nativeElement;
    area.scrollTop = 0;
    area.focus({ preventScroll: true });
  }

  follow(event: MouseEvent) {
    const anchor = (event.target as Element).closest('a');
    if (!anchor) return;
    event.preventDefault();
    this.show(find(anchor.getAttribute('href')?.slice(1)));
  }
}
