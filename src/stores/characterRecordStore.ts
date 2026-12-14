/**
 * Store for schema-2 characters. Every action is a pure function of (record[, sheet]) → record,
 * persisted through the repository. There is no "sync" step anywhere: the sheet is always
 * derived (see useDerivedCharacter), so build actions only ever change decisions.
 *
 * Play actions that depend on maximums (rests, spending a pool) take the current DerivedSheet
 * from the caller — the hook has it already.
 */
import { create } from 'zustand';
import { clearDecision, setDecision, type ChoiceId, type DerivedSheet, type LevelEntry, type ManualEffect } from '../domain/engine';
import type { AbilityScoreSet } from '../domain/engine';
import type { RefId } from '../domain/reference/types';
import type { CharacterRecord, PlayState } from '../domain/character/record';
import * as play from '../domain/character/play';
import { dexieCharacterRecordRepository } from '../data/repositories/DexieCharacterRecordRepository';
import type { CharacterRecordRepository } from '../data/repositories/CharacterRecordRepository';

interface CharacterRecordStore {
  records: CharacterRecord[];
  loaded: boolean;
  /** The character the dashboard / lobby is showing (not persisted, like the classic store). */
  activeId: string | null;
  setActive: (id: string | null) => void;
  load: () => Promise<void>;
  add: (record: CharacterRecord) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Apply a pure change and persist. */
  update: (id: string, fn: (r: CharacterRecord) => CharacterRecord) => Promise<void>;

  // ── Build (decisions) ──
  decide: (id: string, choiceId: ChoiceId, optionIds: string[]) => Promise<void>;
  undecide: (id: string, choiceId: ChoiceId) => Promise<void>;
  addLevel: (id: string, level: LevelEntry) => Promise<void>;
  removeLastLevel: (id: string) => Promise<void>;
  setAbilityBase: (id: string, scores: AbilityScoreSet) => Promise<void>;
  setOrigins: (id: string, origins: { species?: RefId; lineage?: RefId | null; background?: RefId }) => Promise<void>;
  setOverrides: (id: string, overrides: ManualEffect[]) => Promise<void>;

  // ── Play (table state) ──
  playAction: (id: string, fn: (p: PlayState) => PlayState) => Promise<void>;
  damage: (id: string, sheet: DerivedSheet, amount: number, critical?: boolean) => Promise<void>;
  heal: (id: string, sheet: DerivedSheet, amount: number) => Promise<void>;
  spendResource: (id: string, sheet: DerivedSheet, resourceId: string) => Promise<void>;
  restoreResource: (id: string, resourceId: string) => Promise<void>;
  spendSlot: (id: string, sheet: DerivedSheet, spellLevel: number) => Promise<void>;
  restoreSlot: (id: string, spellLevel: number) => Promise<void>;
  shortRest: (id: string, sheet: DerivedSheet) => Promise<void>;
  longRest: (id: string, sheet: DerivedSheet) => Promise<void>;
}

/** Factory so tests can inject an in-memory repository (DIP). */
export function createCharacterRecordStore(repo: CharacterRecordRepository) {
  return create<CharacterRecordStore>()((set, get) => {
    const withBuild = (id: string, fn: (b: CharacterRecord['build']) => CharacterRecord['build']) =>
      get().update(id, r => ({ ...r, build: fn(r.build) }));

    return {
      records: [],
      loaded: false,
      activeId: null,
      setActive: id => set({ activeId: id }),

      load: async () => set({ records: await repo.list(), loaded: true }),

      add: async record => {
        await repo.save(record);
        set(s => ({ records: [...s.records.filter(r => r.id !== record.id), record] }));
      },

      remove: async id => {
        await repo.remove(id);
        set(s => ({ records: s.records.filter(r => r.id !== id), activeId: s.activeId === id ? null : s.activeId }));
      },

      update: async (id, fn) => {
        const current = get().records.find(r => r.id === id);
        if (!current) return;
        const next = fn(current);
        if (next === current) return;
        await repo.save(next);
        set(s => ({ records: s.records.map(r => (r.id === id ? next : r)) }));
      },

      decide: (id, choiceId, optionIds) => withBuild(id, b => setDecision(b, choiceId, optionIds)),
      undecide: (id, choiceId) => withBuild(id, b => clearDecision(b, choiceId)),
      addLevel: (id, level) => withBuild(id, b => ({ ...b, levels: [...b.levels, level] })),
      // Decisions made at the removed level are kept: the engine reports them as orphans, and re-adding the level restores them.
      removeLastLevel: (id) => withBuild(id, b => ({ ...b, levels: b.levels.slice(0, -1) })),
      setAbilityBase: (id, scores) => withBuild(id, b => ({ ...b, abilityBase: scores })),
      setOrigins: (id, o) => withBuild(id, b => ({ ...b, ...o })),
      setOverrides: (id, overrides) => withBuild(id, b => ({ ...b, overrides })),

      playAction: (id, fn) => get().update(id, r => ({ ...r, play: fn(r.play) })),
      damage: (id, sheet, amount, critical) => get().playAction(id, p => play.takeDamage(p, sheet, amount, critical)),
      heal: (id, sheet, amount) => get().playAction(id, p => play.heal(p, sheet, amount)),
      spendResource: (id, sheet, resourceId) => get().playAction(id, p => play.spendResource(p, sheet, resourceId)),
      restoreResource: (id, resourceId) => get().playAction(id, p => play.restoreResource(p, resourceId)),
      spendSlot: (id, sheet, lvl) => get().playAction(id, p => play.spendSlot(p, sheet, lvl)),
      restoreSlot: (id, lvl) => get().playAction(id, p => play.restoreSlot(p, lvl)),
      shortRest: (id, sheet) => get().playAction(id, p => play.shortRest(p, sheet)),
      longRest: (id, sheet) => get().playAction(id, p => play.longRest(p, sheet)),
    };
  });
}

export const useCharacterRecordStore = createCharacterRecordStore(dexieCharacterRecordRepository);
