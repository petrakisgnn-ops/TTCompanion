import type { AbilityScoreSet, ScalingValue } from './types';

export interface ScalingContext {
  /** Level of the class that owns the feature, or the character level when not class-owned. */
  classLevel: number;
  characterLevel: number;
  proficiencyBonus: number;
  /** Final ability scores. Only available after the ability stage — undefined before. */
  scores?: AbilityScoreSet;
}

export const abilityMod = (score: number): number => Math.floor((score - 10) / 2);
export const proficiencyBonusFor = (characterLevel: number): number => Math.ceil(Math.max(1, characterLevel) / 4) + 1;

/** Resolves a ScalingValue to a number. Level tables are 1-indexed by level (table[0] = level 1). */
export function resolveScaling(v: ScalingValue, ctx: ScalingContext): number {
  if (typeof v === 'number') return v;
  switch (v.kind) {
    case 'byLevel': {
      const lvl = v.scope === 'character' ? ctx.characterLevel : ctx.classLevel;
      if (lvl < 1 || v.table.length === 0) return 0;
      return v.table[Math.min(lvl, v.table.length) - 1];
    }
    case 'perLevel':
      return v.amount * Math.floor((v.scope === 'character' ? ctx.characterLevel : ctx.classLevel) / (v.divisor ?? 1));
    case 'sum':
      return Math.max(v.min ?? -Infinity, v.parts.reduce<number>((s, p) => s + resolveScaling(p, ctx), 0));
    case 'abilityMod': {
      if (!ctx.scores) throw new Error('abilityMod scaling evaluated before ability scores are final');
      return Math.max(v.min ?? -Infinity, abilityMod(ctx.scores[v.ability]) + (v.plus ?? 0));
    }
    case 'proficiencyBonus':
      return Math.floor(ctx.proficiencyBonus * (v.multiplier ?? 1));
  }
}
