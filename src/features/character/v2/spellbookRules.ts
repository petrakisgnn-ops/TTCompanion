import type { DerivedSheet, SpellcastingLine } from '../../../domain/engine';
import { refKey, type RefId } from '../../../domain/reference/types';
import type { CharacterRecord } from '../../../domain/character/record';
import type { CompiledContent } from '../../../data/compile';

export interface BookSpell {
  ref: RefId;
  level: number;
  /** Written while levelling (a spellbook choice) or copied from a scroll / another book. */
  origin: 'levelling' | 'copied';
}

/** Gold and hours to copy a spell into a spellbook (same in 2014 and 2024): 50 gp and 2 hours per spell level. */
export const copyCost = (level: number) => ({ gp: 50 * level, hours: 2 * level });

/** Every spell of `line`'s class, by level (1–9), as the compiled spell index lists them. */
export function classSpellsByLevel(compiled: CompiledContent, className: string): Map<number, { ref: RefId; label: string; level: number }[]> {
  const byLevel = new Map<number, { ref: RefId; label: string; level: number }[]>();
  for (let l = 0; l <= 9; l++) byLevel.set(l, compiled.spellsMatching(`level=${l}|class=${className}`));
  return byLevel;
}

/**
 * The spells in a spellbook: those written through levelling (the engine's `spellbook` grants) and
 * those copied in (leveled entries of `learnedSpells` that are on the class list). Sorted by level, name.
 */
export function bookSpells(record: CharacterRecord, sheet: DerivedSheet, line: SpellcastingLine, compiled: CompiledContent): BookSpell[] {
  const byLevel = classSpellsByLevel(compiled, line.classRef.name);
  const levelOf = (ref: RefId) => {
    for (const [l, list] of byLevel) if (list.some(s => refKey(s.ref) === refKey(ref))) return l;
    return undefined;
  };
  const out = new Map<string, BookSpell>();
  for (const s of sheet.spells) {
    if (s.mode !== 'spellbook') continue;
    const level = levelOf(s.spell);
    if (level) out.set(refKey(s.spell), { ref: s.spell, level, origin: 'levelling' });
  }
  for (const s of record.learnedSpells) {
    if (s.grantedBy || out.has(refKey(s))) continue;
    const level = levelOf(s);
    if (level) out.set(refKey(s), { ref: { name: s.name, source: s.source }, level, origin: 'copied' });
  }
  return [...out.values()].sort((a, b) => a.level - b.level || a.ref.name.localeCompare(b.ref.name));
}
