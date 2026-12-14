import { useMemo } from 'react';
import type { DeriveResult, DerivedSheet } from '../../../domain/engine';
import type { CharacterRecord, PlayState } from '../../../domain/character/record';
import * as play from '../../../domain/character/play';
import type { CompiledContent } from '../../../data/compile';
import { useCharacterRecordStore } from '../../../stores/characterRecordStore';
import { useDerivedCharacter } from './useDerivedCharacter';
import { useEngineContent } from './useEngineContent';

/**
 * Everything a widget (or any character-facing component) needs, in one object:
 * the record, the derived sheet, the clamped table state, the compiled content, and actions
 * already bound to this character and its current sheet. Widgets never import a store.
 */
export interface ActiveCharacter {
  id: string;
  record: CharacterRecord;
  result: DeriveResult;
  sheet: DerivedSheet;
  view: ReturnType<typeof play.viewPlay>;
  compiled: CompiledContent;
  act: {
    /** Any table-state change: `act.play(p => play.heal(p, sheet, 5))`. */
    play: (fn: (p: PlayState) => PlayState) => void;
    /** Any record change (notes, inventory, hidden features). */
    update: (fn: (r: CharacterRecord) => CharacterRecord) => void;
    damage: (n: number) => void;
    heal: (n: number) => void;
    gainTempHp: (n: number) => void;
    spendHitDie: (hpGained: number) => void;
    spendResource: (id: string) => void;
    restoreResource: (id: string) => void;
    spendSlot: (level: number) => void;
    restoreSlot: (level: number) => void;
    spendPactSlot: () => void;
    restorePactSlot: () => void;
    shortRest: () => void;
    longRest: () => void;
  };
}

export function useActiveCharacter(id: string | null | undefined): { ch: ActiveCharacter | null; loading: boolean; error: string | null } {
  const { record, derived, view, loading, error } = useDerivedCharacter(id ?? undefined);
  const { compiled } = useEngineContent(record?.build.edition ?? '5.5e');

  const ch = useMemo((): ActiveCharacter | null => {
    if (!record || !derived || !view || !compiled) return null;
    const sheet = derived.sheet;
    const store = useCharacterRecordStore.getState();
    const p = (fn: (s: PlayState) => PlayState) => { void store.playAction(record.id, fn); };
    return {
      id: record.id, record, result: derived, sheet, view, compiled,
      act: {
        play: p,
        update: fn => { void store.update(record.id, fn); },
        damage: n => p(s => play.takeDamage(s, sheet, n)),
        heal: n => p(s => play.heal(s, sheet, n)),
        gainTempHp: n => p(s => play.gainTempHp(s, n)),
        spendHitDie: n => p(s => play.spendHitDie(s, sheet, n)),
        spendResource: rid => p(s => play.spendResource(s, sheet, rid)),
        restoreResource: rid => p(s => play.restoreResource(s, rid)),
        spendSlot: lvl => p(s => play.spendSlot(s, sheet, lvl)),
        restoreSlot: lvl => p(s => play.restoreSlot(s, lvl)),
        spendPactSlot: () => p(s => play.spendPactSlot(s, sheet)),
        restorePactSlot: () => p(play.restorePactSlot),
        shortRest: () => p(s => play.shortRest(s, sheet)),
        longRest: () => p(s => play.longRest(s, sheet)),
      },
    };
  }, [record, derived, view, compiled]);

  return { ch, loading, error };
}
