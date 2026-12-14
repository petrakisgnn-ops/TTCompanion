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

export function classLine(sheet: DerivedSheet): string {
  return sheet.classes.map(c => `${c.ref.name} ${c.level}`).join(' / ');
}

export function speciesLine(record: CharacterRecord): string {
  return record.build.lineage?.name ?? record.build.species.name;
}

export function snapshotOfRecord(record: CharacterRecord, sheet: DerivedSheet): PlayerSnapshot {
  const view = viewPlay(record.play, sheet);
  return {
    name: record.name,
    race: speciesLine(record),
    classes: classLine(sheet),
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
    subtitle: `${speciesLine(record)} · ${classLine(sheet)}`,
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
