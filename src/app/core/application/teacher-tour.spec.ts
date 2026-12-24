import '@angular/compiler';
import { Injector, signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StudyService } from './study.service';
import { TeacherTour } from './teacher-tour';
import { Workspace } from './workspace';

const teacher = signal(true);
const user = signal<{ id: string } | null>({ id: 'a' });
const key = 'kb-teacher-tour:v1:a';
const data = new Map<string, string>();
const setup = () =>
  Injector.create({
    providers: [
      TeacherTour,
      { provide: StudyService, useValue: { user } },
      { provide: Workspace, useValue: { teacher } },
    ],
  }).get(TeacherTour);

beforeEach(() => {
  data.clear();
  user.set({ id: 'a' });
  teacher.set(true);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key),
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('Тур преподавателя', () => {
  it('идёт по шагам, пропускает, завершается и запускается повторно', () => {
    const tour = setup();
    expect(tour.step()).toBeNull();
    tour.next();
    expect(tour.step()).toBeNull();
    tour.start();
    tour.back();
    expect(tour.step()).toBe('groups');
    tour.next();
    expect(tour.step()).toBe('invite');
    tour.back();
    tour.skip();
    tour.next();
    expect(tour.step()).toBe('assignment');
    tour.next();
    tour.next();
    expect(tour.step()).toBe('journal');
    tour.finish();
    expect(tour.step()).toBeNull();
    expect(data.size).toBe(0);
    tour.start();
    expect(tour.step()).toBe('groups');
  });

  it('возобновляет только по запросу, сохраняет только ключ, отвергает устаревший шаг', () => {
    const tour = setup();
    tour.start();
    tour.next();
    tour.pause();
    expect(tour.step()).toBeNull();
    expect([...data]).toEqual([[key, 'invite']]);
    const reopened = setup();
    expect(reopened.step()).toBeNull();
    expect(reopened.saved()).toBe('invite');
    reopened.resume();
    expect(reopened.step()).toBe('invite');
    data.set(key, 'deleted');
    const stale = setup();
    expect(stale.saved()).toBeNull();
    stale.start();
    expect(stale.step()).toBe('groups');
  });

  it('разделяет профили, скрывается при смене кабинета и выходе', () => {
    const tour = setup();
    tour.start();
    tour.next();
    teacher.set(false);
    expect(tour.step()).toBeNull();
    expect(tour.saved()).toBeNull();
    tour.start();
    expect(tour.step()).toBeNull();
    teacher.set(true);
    expect(tour.step()).toBeNull();
    tour.resume();
    expect(tour.step()).toBe('invite');
    user.set({ id: 'b' });
    expect(tour.step()).toBeNull();
    expect(tour.saved()).toBeNull();
    tour.start();
    user.set(null);
    expect(tour.step()).toBeNull();
    user.set({ id: 'a' });
    expect(tour.saved()).toBe('invite');
  });

  it('работает в памяти, если браузер запретил хранение', () => {
    const denied = () => {
      throw new Error('denied');
    };
    vi.stubGlobal('localStorage', { getItem: denied, setItem: denied, removeItem: denied });
    const tour = setup();
    tour.start();
    tour.next();
    tour.pause();
    user.set({ id: 'b' });
    expect(tour.saved()).toBeNull();
    user.set({ id: 'a' });
    tour.resume();
    expect(tour.step()).toBe('invite');
    tour.finish();
    expect(tour.saved()).toBeNull();
  });
});
