export const categories = [
  'Картинка',
  'Подпись к фото',
  'Слово или перевод',
  'Транскрипция',
  'Произношение',
  'Произношение в группе',
  'Неверный перевод',
  'Неверный правильный ответ',
  'Несколько допустимых ответов',
  'Некорректные варианты ответа',
  'Непонятная формулировка',
  'Ошибка в упражнении',
  'Другое',
];
export const statuses = {
  pending: 'На проверке',
  published: 'Опубликовано',
  withdrawn: 'Снято с публикации',
  replaced: 'Заменено',
  new: 'Новое',
  working: 'В работе',
  approved: 'Правка утверждена для учебника',
  question: 'Нужно уточнение',
  ready: 'Ждёт подтверждения',
  revision: 'На доработке',
  fixed: 'Сделано',
  closed: 'Закрыто',
  declined: 'Отклонено',
};
export type ReviewStatus = keyof typeof statuses;
export type ReviewResolution = 'fixed' | 'closed' | 'declined';
export type ReviewAction = ReviewStatus | 'confirm';

export function needsReview(item: Pick<CardReview, 'status' | 'unread'>, admin: boolean) {
  return admin
    ? ['new', 'pending', 'revision'].includes(item.status)
    : item.unread || item.status === 'ready' || item.status === 'question';
}

export function proposedResolution(
  history: { status: ReviewStatus; resolution?: ReviewResolution }[],
) {
  return history.at(-1)?.resolution ?? 'fixed';
}
export function reviewSection(status: ReviewStatus) {
  if (status === 'published') return 'published';
  if (['fixed', 'declined', 'closed', 'withdrawn', 'replaced'].includes(status)) return 'closed';
  return 'open';
}
export function reviewLabel(status: ReviewStatus, kind: string) {
  return status === 'declined' && kind === 'remark' ? 'Не буду делать' : statuses[status];
}
export interface CardSnapshot {
  edition: string;
  id: string;
  lesson: number;
  page: number;
  word: string;
  translation: string;
  ipa: string;
  keys: string[];
  caption: string;
  frame: number;
  version: string;
}
export interface ReviewFile {
  id: string;
  name: string;
  size: number;
  type: string;
  sha256: string;
}
export interface CardReview {
  id: string;
  version: number;
  kind: 'remark' | 'audio';
  audioId?: string;
  sourceId?: string;
  removedAt?: number;
  deleteAfter?: number | null;
  allowDirectClose?: boolean;
  author: string;
  name: string;
  category: string;
  card: CardSnapshot;
  suggestion: string;
  context?: string;
  status: ReviewStatus;
  updated: number;
  unread: boolean;
  history: {
    at: number;
    by: string;
    status: ReviewStatus;
    text: string;
    files: ReviewFile[];
    resolution?: ReviewResolution;
    confirmed?: boolean;
  }[];
}
export interface ReviewDraft {
  requestId: string;
  consent?: boolean;
  source?: { group: string; id: string };
  audioId?: string;
  expectedAudio?: string;
  text?: string;
  suggestion?: string;
  context?: string;
  category?: string;
  card?: CardSnapshot | { id: `exercise-${number}` };
  id?: string;
  version?: number;
  allowDirectClose?: boolean;
  resolution?: ReviewResolution;
  status?: ReviewAction;
}
export class ReviewComparison {
  static forItem(item: Pick<CardReview, 'id' | 'kind' | 'version' | 'status'>, live: string) {
    // Publication and the catalog entry are committed together. The local catalog can lag
    // behind the ticket. Withdrawal always targets that ticket and is rechecked on the server.
    const audio = item.status === 'published' ? item.id : live;
    return new ReviewComparison(item.version, item.kind === 'audio' ? audio : '');
  }
  constructor(
    readonly version: number,
    readonly audio: string,
  ) {}
  matches(version: number, audio: string) {
    return this.version === version && this.audio === audio;
  }
}
export interface TransferItem {
  id: string;
  version: number;
  text: string;
  files: string[];
}
export interface Transfer {
  id: string;
  expires: number;
  items: string[];
}
export abstract class CardReviewsRepository {
  abstract coverage(admin: boolean): Promise<string[]>;
  abstract check(word: string, checked: boolean): Promise<void>;
  abstract issue(items: TransferItem[]): Promise<Transfer & { token: string }>;
  abstract transfers(): Promise<Transfer[]>;
  abstract revoke(id: string): Promise<void>;
  abstract purgeAudio(id: string, version: number): Promise<void>;
  abstract list(admin: boolean): Promise<CardReview[]>;
  abstract send(data: ReviewDraft, files: File[]): Promise<string>;
  abstract read(item: CardReview): Promise<void>;
}
