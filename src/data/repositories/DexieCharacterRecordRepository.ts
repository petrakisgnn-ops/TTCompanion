import { db } from '../db';
import type { CharacterRecordRepository } from './CharacterRecordRepository';

export const dexieCharacterRecordRepository: CharacterRecordRepository = {
  list: () => db.characterRecords.toArray(),
  get: id => db.characterRecords.get(id),
  save: record => db.characterRecords.put(record).then(() => undefined),
  remove: id => db.characterRecords.delete(id),
};
