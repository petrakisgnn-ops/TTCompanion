/**
 * Read-only access to classic (pre-engine) characters, kept in the Dexie `characters` table as a
 * backup. Only the one-time conversion and JSON import use this.
 */
import { db } from '../db';
import type { Character } from '../../domain/character/types';
import { classSourceFor } from '../../domain/rules/classData';

/** Fills fields added over the classic model's lifetime so the migration can rely on them. */
export function normalizeLegacy(c: Character): Character {
  const edition = c.edition ?? '5e';
  return {
    ...c,
    edition,
    // 2024 characters made before class sources were edition-aware point at the 2014 class.
    classes: (c.classes ?? []).map(cl => (edition === '5.5e' && cl.classRef.source === 'PHB'
      ? { ...cl, classRef: { ...cl.classRef, source: classSourceFor(cl.classRef.name, edition) } } : cl)),
    proficiencies: { ...c.proficiencies, expertise: c.proficiencies?.expertise ?? [] },
    featureChoices: c.featureChoices ?? {},
    customItems: c.customItems ?? [],
    hitDiceSpent: c.hitDiceSpent ?? 0,
    deathSaves: c.deathSaves ?? { successes: 0, failures: 0 },
    concentration: c.concentration ?? null,
    conditions: c.conditions ?? [],
    currency: c.currency ?? { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
    knownSpells: c.knownSpells ?? [],
    preparedSpells: c.preparedSpells ?? [],
    optionalFeatures: c.optionalFeatures ?? [],
    masteredWeapons: c.masteredWeapons ?? [],
    feats: c.feats ?? [],
    resources: c.resources ?? [],
    inventory: c.inventory ?? [],
    alignment: c.alignment ?? null,
    personality: c.personality ?? { trait: '', ideal: '', bond: '', flaw: '' },
    appearance: c.appearance ?? { age: '', height: '', weight: '', eyes: '', skin: '', hair: '' },
    dashboard: c.dashboard ?? { widgets: [] },
    notes: c.notes ?? '',
  };
}

export async function loadLegacyCharacters(): Promise<Character[]> {
  return (await db.characters.toArray()).map(normalizeLegacy);
}
