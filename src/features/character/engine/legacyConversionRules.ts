import type { Character } from '../../../domain/character/types';
import type { CharacterRecord } from '../../../domain/character/record';
import { migrateCharacter } from '../../../domain/character/migrate';
import { loadLegacyCharacters, normalizeLegacy } from '../../../data/legacy/legacyCharacters';
import { loadEngineContent } from '../../../data/content/loadContent';
import { useCharacterRecordStore } from '../../../stores/characterRecordStore';

export interface ConversionReport { converted: CharacterRecord[]; failed: { name: string; error: string }[] }

/** Converts classic characters to engine records. The originals are never modified. */
export async function convertCharacters(classic: Character[], existing: CharacterRecord[]): Promise<ConversionReport> {
  const done = new Set(existing.flatMap(r => (r.migratedFrom ? [r.migratedFrom.id] : [])));
  const takenIds = new Set(existing.map(r => r.id));
  const report: ConversionReport = { converted: [], failed: [] };
  for (const raw of classic) {
    const old = normalizeLegacy(raw);
    if (done.has(old.id) || takenIds.has(old.id)) continue;
    try {
      const compiled = await loadEngineContent(old.edition);
      const { record } = migrateCharacter(old, compiled.content);
      // Keep the original id so anything keyed by it (DM initiative, links) still points at the character.
      report.converted.push({ ...record, id: old.id });
    } catch (e) {
      report.failed.push({ name: old.name, error: String(e) });
    }
  }
  return report;
}

/** One-time, idempotent: converts every classic character in the database that hasn't been converted yet. */
export async function convertLegacyDatabase(): Promise<ConversionReport> {
  const store = useCharacterRecordStore.getState();
  if (!store.loaded) await store.load();
  const classic = await loadLegacyCharacters();
  if (!classic.length) return { converted: [], failed: [] };
  const report = await convertCharacters(classic, useCharacterRecordStore.getState().records);
  for (const r of report.converted) await useCharacterRecordStore.getState().add(r);
  return report;
}
