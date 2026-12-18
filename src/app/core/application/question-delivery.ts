import type { QuestionOutbox, QuestionsRepository } from '../domain/questions';

export function rejected(error: unknown) {
  return /permission-denied|invalid-argument|failed-precondition|not-found/.test(
    String((error as { code?: string })?.code ?? ''),
  );
}

// Persist until a receipt is confirmed. A transient failure must not reorder replies.
export async function deliverQuestions(
  owner: string,
  outbox: QuestionOutbox,
  remote: QuestionsRepository,
  valid: () => boolean,
) {
  for (const item of await outbox.list(owner)) {
    if (!valid()) return;
    if (item.stopped) continue;
    try {
      await remote.send(item);
      await outbox.remove(owner, item.id);
    } catch (error) {
      if (!rejected(error)) throw error;
      await outbox.stop(owner, item.id);
    }
  }
}
