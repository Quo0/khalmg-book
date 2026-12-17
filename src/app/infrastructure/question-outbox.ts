import Dexie, { Table } from 'dexie';
import { QuestionOutbox, QueuedQuestion } from '../core/domain/questions';

// Separate from the study journal so backup/restore can never replay a send.
export class DexieQuestionOutbox extends Dexie implements QuestionOutbox {
  private outgoing!: Table<QueuedQuestion, [string, string]>;
  constructor() {
    super('khalmg-questions-v1');
    this.version(1).stores({ outgoing: '[owner+id],owner' });
  }
  list(owner: string) {
    return this.outgoing.where('owner').equals(owner).sortBy('at');
  }
  async add(item: QueuedQuestion) {
    await this.outgoing.add(item);
  }
  async stop(owner: string, id: string) {
    await this.outgoing.update([owner, id], { stopped: true });
  }
  async remove(owner: string, id: string) {
    await this.outgoing.delete([owner, id]);
  }
}
