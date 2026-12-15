/**
 * The new persisted character (schema 2): decisions + table state + the player's own text.
 * Nothing computed is stored — the sheet comes from `derive(toEngineBuild(record), content)`.
 * See plan-rules-engine.md §2.1. The old `Character` (types.ts) stays untouched until cut-over.
 */
import type { CharacterBuild } from '../engine';
import type { RefId } from '../reference/types';
import type { DashboardLayout } from '../widgets/types';
import type { Appearance, Currency, InventoryItem, KnownSpellRef, Personality } from './types';
import type { CustomItem } from './customItems';

/** Everything that changes at the table. Counts of USED things, so a new maximum never needs reconciling. */
export interface PlayState {
  hpCurrent: number;
  hpTemp: number;
  /** Temporary change to max HP (Aid +5, a curse −10). */
  maxHpModifier?: number;
  maxHpModifierNote?: string;
  hitDiceSpent: number;
  /** Resource id → uses spent. */
  resourcesUsed: Record<string, number>;
  /** Spent slots per spell level, index 0 = 1st level. */
  slotsUsed: number[];
  pactSlotsUsed: number;
  conditions: string[];
  concentration: RefId | null;
  deathSaves: { successes: number; failures: number };
  preparedSpells: RefId[];
  currency: Currency;
}

export interface CharacterRecord {
  schema: 2;
  id: string;
  name: string;
  /** Decisions only. `equipment` is ignored here — it's taken from `inventory` (see toEngineBuild). */
  build: CharacterBuild;
  play: PlayState;
  inventory: InventoryItem[];
  customItems: CustomItem[];
  /** Spells learned through class spellcasting (spellbook / known list). Granted spells come from the engine. */
  learnedSpells: KnownSpellRef[];
  /** Weapons whose Mastery property is in use (count comes from the engine). */
  masteredWeapons: RefId[];
  alignment: string | null;
  personality: Personality;
  appearance: Appearance;
  notes: string;
  dashboard: DashboardLayout;
  hiddenFeatures?: string[];
  /** Built as a D&D: World of Warcraft class ("Mage" for a Wizard) — shown as "Mage (Wizard 5)". */
  wowClass?: string | null;
  /** Set when this record was converted from an old character. */
  migratedFrom?: { id: string; at: string; notes: string[] };
}

export const emptyPlayState = (hpCurrent = 0): PlayState => ({
  hpCurrent, hpTemp: 0, hitDiceSpent: 0, resourcesUsed: {}, slotsUsed: Array(9).fill(0) as number[], pactSlotsUsed: 0,
  conditions: [], concentration: null, deathSaves: { successes: 0, failures: 0 }, preparedSpells: [],
  currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
});

/** The engine's view of a record: its build, with equipment taken from the inventory. */
export function toEngineBuild(record: CharacterRecord): CharacterBuild {
  return {
    ...record.build,
    equipment: record.inventory.map(i => ({ itemRef: i.itemRef, equipped: i.equipped, ...(i.attuned ? { attuned: true } : {}) })),
  };
}
