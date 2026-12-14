import type { CharacterRecord } from '../../domain/character/record';

/** Persistence for schema-2 characters (decisions + table state). See plan-rules-engine.md Phase E. */
export interface CharacterRecordRepository {
  list(): Promise<CharacterRecord[]>;
  get(id: string): Promise<CharacterRecord | undefined>;
  save(record: CharacterRecord): Promise<void>;
  remove(id: string): Promise<void>;
}
