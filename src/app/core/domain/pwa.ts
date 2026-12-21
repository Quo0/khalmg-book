export type UpdateNotice =
  { type: 'downloading' | 'failed' | 'unrecoverable' } | { type: 'installed'; build: string };

export abstract class UpdateDriver {
  abstract readonly build: string;
  abstract listen(notify: (notice: UpdateNotice) => void): () => void;
  abstract check(): Promise<void>;
  abstract reload(target?: string): void;
}
