import { describe, expect, it } from 'vitest';
import { tourSteps, tourMessage, savedStep } from './teacher-tour';
import { guideTopics } from './teacher-guide';

describe('Первое занятие', () => {
  it('у каждого шага есть своя статья и стабильный ключ', () => {
    expect(tourSteps).toEqual(['groups', 'invite', 'assignment', 'preview', 'journal']);
    for (const step of tourSteps) {
      expect(guideTopics).toContain(step);
      expect(savedStep(step)).toBe(step);
    }
    expect(savedStep('obsolete')).toBeNull();
    expect(savedStep(null)).toBeNull();
  });

  it('учитывает доступность действия, в том числе архив и пустой журнал', () => {
    expect(tourMessage('assignment', { screen: 'overview' })).toContain('Мои черновики заданий');
    expect(tourMessage('invite', { screen: 'overview' })).toContain('активная группа');
    expect(tourMessage('groups', { screen: 'archive' })).toContain('Вернуть в активные');
    expect(tourMessage('invite', { screen: 'closed' })).toContain('Вернуть в активные');
    expect(tourMessage('invite', { screen: 'member' })).toContain('Действия группы');
    expect(tourMessage('journal', { screen: 'member' })).toContain('истори');
    expect(tourMessage('invite', { screen: 'editor' })).toContain('активная группа');
    expect(tourMessage('journal', { screen: 'journal' })).toContain('появятся');
    expect(tourMessage('journal', { screen: 'journal', results: true })).toContain('ячейку');
    expect(tourMessage('assignment', { screen: 'editor' })).toContain('автоматически');
    expect(tourMessage('preview', { screen: 'editor' })).toContain('Проверить задание');
  });
});
