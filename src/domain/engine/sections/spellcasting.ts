import { refKey } from '../../reference/types';
import { abilityMod } from '../scaling';
import type { CasterProgression, SpellcastingLine } from '../types';
import { scale, sourceOf, sumModifiers, type SectionContext } from './context';

/** The multiclass spellcaster table (PHB) — also the full-caster table. Row = caster level 1–20, column = spell level 1–9. */
const MULTICLASS_SLOTS: readonly number[][] = [
  [2, 0, 0, 0, 0, 0, 0, 0, 0], [3, 0, 0, 0, 0, 0, 0, 0, 0], [4, 2, 0, 0, 0, 0, 0, 0, 0], [4, 3, 0, 0, 0, 0, 0, 0, 0],
  [4, 3, 2, 0, 0, 0, 0, 0, 0], [4, 3, 3, 0, 0, 0, 0, 0, 0], [4, 3, 3, 1, 0, 0, 0, 0, 0], [4, 3, 3, 2, 0, 0, 0, 0, 0],
  [4, 3, 3, 3, 1, 0, 0, 0, 0], [4, 3, 3, 3, 2, 0, 0, 0, 0], [4, 3, 3, 3, 2, 1, 0, 0, 0], [4, 3, 3, 3, 2, 1, 0, 0, 0],
  [4, 3, 3, 3, 2, 1, 1, 0, 0], [4, 3, 3, 3, 2, 1, 1, 0, 0], [4, 3, 3, 3, 2, 1, 1, 1, 0], [4, 3, 3, 3, 2, 1, 1, 1, 0],
  [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

/**
 * Caster level a class contributes to the multiclass table. '1/2' (2014 Paladin/Ranger) rounds
 * down; 'artificer' (Artificer, and 2024 Paladin/Ranger, which the data marks this way) rounds up.
 */
export function multiclassCasterLevel(progression: CasterProgression, classLevel: number): number {
  switch (progression) {
    case 'full': return classLevel;
    case '1/2': return Math.floor(classLevel / 2);
    case 'artificer': return Math.ceil(classLevel / 2);
    case '1/3': return Math.floor(classLevel / 3);
    case 'pact': return 0;
  }
}

const padTo9 = (row: readonly number[] | undefined): number[] => Array.from({ length: 9 }, (_, i) => row?.[i] ?? 0);

export function computeSpellcasting(ctx: SectionContext): {
  lines: SpellcastingLine[];
  slots: number[];
  pact?: { slots: number; slotLevel: number };
} {
  const scores = ctx.scores!;
  const pb = ctx.proficiencyBonus;
  const levelOf = (k: string) => ctx.levels.classLevels.get(k) ?? 0;

  const dcBonus = sumModifiers(ctx, 'spellSaveDc');
  const attackBonus = sumModifiers(ctx, 'spellAttack');
  const lines: SpellcastingLine[] = ctx.acc.spellcasting.map(s => {
    const e = s.effect;
    const mod = abilityMod(scores[e.ability]);
    return {
      classRef: e.classRef,
      ability: e.ability,
      progression: e.progression,
      saveDc: 8 + pb + mod + dcBonus.total,
      attackBonus: pb + mod + attackBonus.total,
      ...(e.spellbook ? { spellbook: true } : {}),
      ...(dcBonus.sources.length ? { saveDcSources: dcBonus.sources } : {}),
      ...(attackBonus.sources.length ? { attackSources: attackBonus.sources } : {}),
      ...(e.cantrips !== undefined ? { cantrips: scale(ctx, e.cantrips, s.from) } : {}),
      ...(e.prepared !== undefined ? { prepared: scale(ctx, e.prepared, s.from) } : {}),
      ...(e.known !== undefined ? { known: scale(ctx, e.known, s.from) } : {}),
      source: sourceOf(s),
    };
  });

  // Slots: own table when exactly one class casts with slots, else the shared multiclass table.
  const slotCasters = ctx.acc.spellcasting.filter(s => s.effect.progression !== 'pact');
  const slotClasses = new Set(slotCasters.map(s => refKey(s.effect.classRef)));
  let slots = padTo9(undefined);
  if (slotClasses.size === 1) {
    const s = slotCasters[0];
    const lvl = levelOf(refKey(s.effect.classRef));
    slots = s.effect.slotTable
      ? padTo9(s.effect.slotTable[Math.min(lvl, s.effect.slotTable.length) - 1])
      : padTo9(MULTICLASS_SLOTS[multiclassCasterLevel(s.effect.progression, lvl) - 1]);
  } else if (slotClasses.size > 1) {
    const seen = new Set<string>();
    let casterLevel = 0;
    for (const s of slotCasters) {
      const k = refKey(s.effect.classRef);
      if (seen.has(k)) continue;
      seen.add(k);
      casterLevel += multiclassCasterLevel(s.effect.progression, levelOf(k));
    }
    slots = padTo9(MULTICLASS_SLOTS[Math.min(20, casterLevel) - 1]);
  }

  const pactSrc = ctx.acc.spellcasting.find(s => s.effect.progression === 'pact' && s.effect.pactTable);
  let pact: { slots: number; slotLevel: number } | undefined;
  if (pactSrc) {
    const table = pactSrc.effect.pactTable!;
    const row = table[Math.min(levelOf(refKey(pactSrc.effect.classRef)), table.length) - 1];
    if (row && row[0] > 0) pact = { slots: row[0], slotLevel: row[1] };
  }

  return { lines, slots, ...(pact ? { pact } : {}) };
}
