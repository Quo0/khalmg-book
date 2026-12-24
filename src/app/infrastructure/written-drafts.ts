import Dexie, { Table } from 'dexie';
import { WrittenDrafts, WorkTarget, WriteRequest } from '../core/domain/written-work';

type Address = [string, string, string, number];
const address = (t: WorkTarget): Address => [t.student, t.group, t.assignment, t.joinedAt];

// Private drafts must never enter journal sync or an exported backup.
export class DexieWrittenDrafts extends Dexie implements WrittenDrafts {
  private drafts!: Table<WriteRequest, Address>;
  constructor() {
    super('khalmg-written-drafts-v1');
    this.version(1).stores({ drafts: '[student+group+assignment+joinedAt]' });
  }
  async load(target: WorkTarget) {
    return (await this.drafts.get(address(target))) ?? null;
  }
  async save(draft: WriteRequest) {
    await this.drafts.put(draft);
  }
  async remove(target: WorkTarget, requestId: string) {
    const key = address(target);
    await this.transaction('rw', this.drafts, async () => {
      if ((await this.drafts.get(key))?.requestId === requestId) await this.drafts.delete(key);
    });
  }
}
