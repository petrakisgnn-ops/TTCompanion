/**
 * Read-only projections of an engine character for places that only need a summary: the DM's
 * party roster / combat tracker and the multiplayer lobby snapshot. Pure.
 */
import type { PcCombatMeta } from '../dm/types';
import type { CombatantView } from '../dm/combatant';
import type { PlayerSnapshot } from '../session/types';
import type { DerivedSheet } from '../engine';
import type { CharacterRecord } from './record';
import { viewPlay } from './play';
import { classDisplay } from '../rules/wowClasses';

/** "Wizard 5", or "Mage (Wizard 5)" for a character built as a D&D: World of Warcraft class. */
export function classLine(sheet: DerivedSheet, record?: Pick<CharacterRecord, 'wowClass'>): string {
  return classDisplay(sheet.classes, record?.wowClass);
}

export function speciesLine(record: CharacterRecord): string {
  return record.build.lineage?.name ?? record.build.species.name;
}

export function snapshotOfRecord(record: CharacterRecord, sheet: DerivedSheet): PlayerSnapshot {
  const view = viewPlay(record.play, sheet);
  return {
    name: record.name,
    race: speciesLine(record),
    classes: classLine(sheet, record),
    level: sheet.level,
    hp: { current: view.hpCurrent, max: view.maxHp },
    ac: sheet.ac.value,
  };
}

export function recordToCombatant(record: CharacterRecord, sheet: DerivedSheet, meta: PcCombatMeta | undefined): CombatantView {
  const view = viewPlay(record.play, sheet);
  return {
    id: record.id,
    kind: 'pc',
    name: record.name,
    subtitle: `${speciesLine(record)} · ${classLine(sheet, record)}`,
    ac: sheet.ac.value,
    hp: { current: view.hpCurrent, max: view.maxHp },
    passivePerception: sheet.passivePerception,
    conditions: record.play.conditions,
    initiative: meta?.initiative ?? null,
    disposition: null,
    editable: false,
    dexMod: sheet.abilities.dex.mod,
  };
}
