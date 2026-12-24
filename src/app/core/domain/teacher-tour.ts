import type { GuideTopic } from './teacher-guide';

export const tourSteps = [
  'groups',
  'invite',
  'assignment',
  'preview',
  'journal',
] as const satisfies readonly GuideTopic[];
export type TourStep = (typeof tourSteps)[number];

export interface TourContext {
  screen:
    | 'outside'
    | 'overview'
    | 'archive'
    | 'closed'
    | 'group'
    | 'member'
    | 'invite'
    | 'drafts'
    | 'editor'
    | 'edit'
    | 'review'
    | 'journal'
    | 'missing';
  active?: boolean;
  hasArchive?: boolean;
  results?: boolean;
}

export function savedStep(key: string | null): TourStep | null {
  return tourSteps.find((step) => step === key) ?? null;
}

export const tourTitles: Record<TourStep, string> = {
  groups: 'Выберите группу',
  invite: 'Пригласите учеников',
  assignment: 'Подготовьте задание',
  preview: 'Проверьте задание',
  journal: 'Посмотрите результаты',
};

export function tourMessage(step: TourStep, ctx: TourContext): string {
  const screen = ctx.screen;
  const overview = screen === 'overview' || screen === 'outside' || screen === 'drafts';
  const restore = 'Откройте группу в архиве и нажмите «Вернуть в активные».';
  const draft = 'В «Моих группах» откройте «Мои черновики заданий» → «Новое задание».';
  const outside = screen === 'outside' ? 'Откройте «Группы». ' : '';
  const editor = screen === 'editor' || screen === 'edit' || screen === 'review';
  if (screen === 'missing')
    return 'Это задание недоступно. Вернитесь в «Мои группы» и выберите другое.';
  if (screen === 'closed' && step !== 'journal') {
    return 'Группа завершена. Чтобы снова приглашать учеников и выдавать задания, нажмите «Вернуть в активные». Для пробы подойдёт личный черновик.';
  }
  if (screen === 'archive' && step !== 'journal') {
    return restore + ' Можно начать и без группы. ' + draft;
  }
  switch (step) {
    case 'groups':
      if (editor || screen === 'drafts')
        return 'Черновик можно подготовить без группы. Группу для выдачи вы выберете при назначении.';
      if (!overview)
        return 'Группа уже открыта. Проверьте название вверху. Выбрать другую можно через «Мои группы».';
      if (ctx.active)
        return (
          outside + 'Откройте активную группу или нажмите «Создать группу», чтобы добавить новую.'
        );
      if (ctx.hasArchive) return outside + restore + ' Или создайте новую группу.';
      return (
        outside +
        'Введите название, например «Начинающие по средам», и нажмите «Создать группу». Можно пропустить этот шаг и попробовать черновик.'
      );
    case 'invite':
      if (screen === 'invite')
        return 'Укажите имя и почту ученика. Личную ссылку вы передаёте сами. Для знакомства с туром оставьте поля пустыми.';
      if (screen === 'member')
        return 'Откройте «Действия группы» → «Пригласить». Личную ссылку вы передаёте сами. Вступившие появятся во вкладке «Ученики».';
      if ((overview || editor) && !ctx.active)
        return 'Для приглашения нужна активная группа. Шаг можно пропустить и перейти к личному черновику.';
      return (
        (overview || editor
          ? 'В активной группе нажмите «Пригласить». '
          : 'Нажмите «Пригласить» вверху группы. На телефоне это значок человека с плюсом. ') +
        'Передайте личную ссылку ученику. После вступления он появится во вкладке «Ученики».'
      );
    case 'assignment':
      if (screen === 'edit')
        return 'Вы редактируете выданное задание. Для пробы используйте отдельный черновик в «Моих группах».';
      if (screen === 'review') return 'Чтобы изменить содержание, нажмите «К редактированию».';
      if (screen === 'editor')
        return 'Черновик сохраняется автоматически и виден только вам. Введите название, выберите слова и направление. Для упражнения нажмите «Добавить задачу».';
      if (screen === 'drafts')
        return 'Нажмите «Новое задание». Черновик сохраняется автоматически и виден только вам.';
      if (overview)
        return outside + draft + ' Черновик сохраняется автоматически и виден только вам.';
      return 'В «Заданиях» нажмите «Новое задание». Выберите слова и направление. Черновик сохраняется автоматически и виден только вам.';
    case 'preview':
      if (screen === 'review')
        return 'Нажмите «Глазами ученика». Затем вернитесь к редактированию. Перед выдачей сверьте группу, число учеников и срок.';
      if (screen === 'edit')
        return 'Вы меняете уже выданное задание. Сверьте изменения и срок перед сохранением.';
      return 'В редакторе добавьте слова или задачу и нажмите «Проверить задание» → «Глазами ученика». Перед назначением сверьте группу, число учеников и срок. Можно оставить черновик.';
    case 'journal':
      if (screen === 'member')
        return 'В истории ученика выберите задание, чтобы посмотреть его результат. К общему журналу можно вернуться кнопкой со стрелкой.';
      if (screen === 'journal' && ctx.results)
        return 'Нажмите имя ученика для истории или ячейку для результата по заданию. Вопросы учеников находятся во вкладке «Вопросы».';
      return 'Результаты появятся в «Журнале» группы после выдачи задания и синхронизации ответов. Вопросы учеников ищите во вкладке «Вопросы».';
  }
}
