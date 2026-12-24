import '@angular/compiler';
import { Injector, signal } from '@angular/core';
import { expect, it, vi } from 'vitest';
import { StudyService } from './study.service';
import { TeacherHelp } from './teacher-help';
import { Workspace } from './workspace';

it('закрывает справку при смене кабинета, профиля или выходе', () => {
  const teacher = signal(true);
  const user = signal<{ id: string } | null>({ id: 'first' });
  const injector = Injector.create({
    providers: [
      TeacherHelp,
      { provide: Workspace, useValue: { teacher } },
      { provide: StudyService, useValue: { user } },
    ],
  });
  const help = injector.get(TeacherHelp);
  const focus = vi.fn();
  const button = { focus, isConnected: true } as unknown as HTMLElement;
  help.open('groups', button);
  expect(help.request()?.topic).toBe('groups');
  help.close(false);
  expect(help.request()).toBeNull();
  expect(focus).not.toHaveBeenCalled();
  help.open('groups', button);
  teacher.set(false);
  expect(help.request()).toBeNull();
  help.open('invite', button);
  expect(help.request()).toBeNull();
  teacher.set(true);
  expect(help.request()).toBeNull();
  help.open('journal', button);
  user.set({ id: 'second' });
  expect(help.request()).toBeNull();
  help.open('written', button);
  user.set(null);
  expect(help.request()).toBeNull();
  help.close();
  expect(focus).not.toHaveBeenCalled();
  injector.destroy();
});
