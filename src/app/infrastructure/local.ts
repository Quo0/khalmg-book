import Dexie, { Table } from 'dexie';
import {
  Change,
  Journal,
  project,
  StudyScheduler,
  StudyState,
} from '../modules/training/domain/study';

interface Row {
  owner: string;
  id: string;
  change: Change;
  pending: number;
}
class StudyDatabase extends Dexie {
  events!: Table<Row, [string, string]>;
  snapshots!: Table<{ owner: string; state: StudyState }, string>;
  constructor() {
    super('khalmg-v1');
    this.version(1).stores({ events: '[owner+id],owner,[owner+pending]', snapshots: 'owner' });
  }
}
export class DexieJournal implements Journal {
  private db = new StudyDatabase();
  async list(owner: string) {
    return (await this.db.events.where('owner').equals(owner).toArray()).map((r) => r.change);
  }
  async pending(owner: string) {
    return (await this.db.events.where('[owner+pending]').equals([owner, 1]).toArray()).map(
      (r) => r.change,
    );
  }
  async ack(owner: string, ids: string[]) {
    await this.db.events
      .where('[owner+id]')
      .anyOf(ids.map((id) => [owner, id]))
      .modify({ pending: 0 });
  }
  async merge(owner: string, changes: Change[], scheduler: StudyScheduler, local: boolean) {
    return this.db.transaction('rw', this.db.events, this.db.snapshots, async () => {
      const existing = new Set((await this.list(owner)).map((e) => e.id));
      const fresh = changes.filter((e) => !existing.has(e.id) && existing.add(e.id));
      if (fresh.length)
        await this.db.events.bulkAdd(
          fresh.map((change) => ({ owner, id: change.id, change, pending: local ? 1 : 0 })),
        );
      const state = project(await this.list(owner), scheduler);
      await this.db.snapshots.put({ owner, state });
      return state;
    });
  }
}
