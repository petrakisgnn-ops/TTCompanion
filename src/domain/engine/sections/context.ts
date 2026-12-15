import type { ActiveFeature, LevelSummary } from '../collect';
import type { ContentIndex, ArmorStats } from '../content';
import type { Accumulator, Sourced } from '../effectHandlers';
import { resolveScaling, type ScalingContext } from '../scaling';
import type { AbilityScoreSet, CharacterBuild, Effect, EffectCondition, ScalingValue, Source } from '../types';

export interface WornGear {
  armor?: { name: string; stats: ArmorStats };
  shield?: { name: string; stats: ArmorStats };
}

/** Everything a sheet section may read. Built once per derive() call. */
export interface SectionContext {
  build: CharacterBuild;
  content: ContentIndex;
  acc: Accumulator;
  levels: LevelSummary;
  proficiencyBonus: number;
  gear: WornGear;
  /** Set after the ability section runs. */
  scores?: AbilityScoreSet;
}

export function scalingCtx(ctx: SectionContext, from: ActiveFeature): ScalingContext {
  return {
    classLevel: from.classKey ? (ctx.levels.classLevels.get(from.classKey) ?? 0) : ctx.levels.characterLevel,
    characterLevel: ctx.levels.characterLevel,
    proficiencyBonus: ctx.proficiencyBonus,
    scores: ctx.scores,
  };
}

export const scale = (ctx: SectionContext, v: ScalingValue, from: ActiveFeature): number =>
  resolveScaling(v, scalingCtx(ctx, from));

export const sourceOf = (s: Sourced<unknown>, amount?: number): Source => ({
  featureInstanceId: s.from.instanceId,
  label: s.label,
  ...(amount !== undefined ? { amount } : {}),
});

export function conditionsHold(ctx: SectionContext, conditions: EffectCondition[] | undefined): boolean {
  for (const c of conditions ?? []) {
    if (c === 'wearingArmor' && !ctx.gear.armor) return false;
    if (c === 'notWearingArmor' && ctx.gear.armor) return false;
    if (c === 'notWearingHeavyArmor' && ctx.gear.armor?.stats.kind === 'heavy') return false;
    if (c === 'noShield' && ctx.gear.shield) return false;
  }
  return true;
}

type Modifier = Sourced<Extract<Effect, { kind: 'modifier' }>>;

/** Sum of the active modifiers for one target, with their sources. */
export function sumModifiers(ctx: SectionContext, target: string): { total: number; sources: Source[] } {
  let total = 0;
  const sources: Source[] = [];
  for (const m of ctx.acc.modifiers as Modifier[]) {
    if (m.effect.target !== target || !conditionsHold(ctx, m.effect.conditions)) continue;
    const v = scale(ctx, m.effect.value, m.from);
    total += v;
    sources.push(sourceOf(m, v));
  }
  return { total, sources };
}
