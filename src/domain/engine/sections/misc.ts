import type { DefenseType, DerivedSheet, ResourceLine, SpellGrantLine, Traced } from '../types';
import { scale, scalingCtx, sourceOf, sumModifiers, type SectionContext } from './context';

/** Base speed per mode = highest granted (species 30, a fly speed from a feat, …), then `speed.<mode>` modifiers. */
export function computeSpeed(ctx: SectionContext): DerivedSheet['speed'] {
  const base = new Map<string, Traced<number>>();
  for (const s of ctx.acc.speeds) {
    const cur = base.get(s.effect.mode);
    if (!cur || s.effect.value > cur.value) base.set(s.effect.mode, { value: s.effect.value, sources: [sourceOf(s, s.effect.value)] });
  }
  if (!base.has('walk')) base.set('walk', { value: 30, sources: [{ featureInstanceId: 'default', label: 'Default', amount: 30 }] });

  // Heavy armor without the Strength it needs: Speed -10 ft (every mode).
  const armor = ctx.gear.armor;
  const tooHeavy = armor?.stats.strength && ctx.scores && ctx.scores.str < armor.stats.strength
    ? { featureInstanceId: 'armor', label: `${armor.name} (needs Strength ${armor.stats.strength})`, amount: -10 } : undefined;

  const out: DerivedSheet['speed'] = {};
  for (const [mode, b] of base) {
    const mods = sumModifiers(ctx, `speed.${mode}`);
    out[mode] = {
      value: b.value + mods.total + (tooHeavy ? -10 : 0),
      sources: [...b.sources, ...mods.sources, ...(tooHeavy ? [tooHeavy] : [])],
    };
  }
  return out;
}

export function computeSenses(ctx: SectionContext): DerivedSheet['senses'] {
  const out: DerivedSheet['senses'] = {};
  for (const s of ctx.acc.senses) if (!s.effect.orIncrease) out[s.effect.sense] = Math.max(out[s.effect.sense] ?? 0, s.effect.range);
  for (const s of ctx.acc.senses) {
    const { sense, range, orIncrease } = s.effect;
    if (orIncrease) out[sense] = out[sense] ? out[sense] + orIncrease : Math.max(out[sense] ?? 0, range);
  }
  return out;
}

export function computeDefenses(ctx: SectionContext): DerivedSheet['defenses'] {
  const out: Record<DefenseType, Map<string, Traced<string>>> = {
    resistance: new Map(), immunity: new Map(), vulnerability: new Map(), conditionImmunity: new Map(),
  };
  for (const d of ctx.acc.defenses) {
    const bucket = out[d.effect.type];
    const k = d.effect.value.toLowerCase();
    const cur = bucket.get(k) ?? { value: d.effect.value, sources: [] };
    cur.sources.push(sourceOf(d));
    bucket.set(k, cur);
  }
  return {
    resistance: [...out.resistance.values()],
    immunity: [...out.immunity.values()],
    vulnerability: [...out.vulnerability.values()],
    conditionImmunity: [...out.conditionImmunity.values()],
  };
}

/**
 * Resource pools. Same id from two sources (Channel Divinity: Cleric + Paladin) → the larger pool
 * wins; on a tie the later feature wins, so an upgrade feature (Font of Inspiration: same pool,
 * now recharging on a short rest) simply re-declares the resource.
 */
export function computeResources(ctx: SectionContext): ResourceLine[] {
  const byId = new Map<string, ResourceLine>();
  for (const r of ctx.acc.resources) {
    const max = scale(ctx, r.effect.max, r.from);
    if (max <= 0) continue;
    const line: ResourceLine = {
      id: r.effect.id,
      label: r.effect.label,
      max,
      recharge: r.effect.recharge,
      ...(r.effect.shortRestRegain !== undefined ? { shortRestRegain: scale(ctx, r.effect.shortRestRegain, r.from) } : {}),
      source: sourceOf(r),
    };
    const cur = byId.get(line.id);
    if (!cur || line.max >= cur.max) byId.set(line.id, line);
  }
  return [...byId.values()];
}

/** Spell grants, minus those whose own `minLevel` isn't reached yet. `ability: 'choice'` was resolved by collect(). */
export function computeSpells(ctx: SectionContext): SpellGrantLine[] {
  return ctx.acc.spells.filter(s => s.effect.minLevel === undefined || scalingCtx(ctx, s.from).classLevel >= s.effect.minLevel).map(s => ({
    spell: s.effect.spell,
    mode: s.effect.mode,
    ...(s.effect.ability && s.effect.ability !== 'choice' ? { ability: s.effect.ability } : {}),
    ...(s.effect.uses !== undefined ? { uses: scale(ctx, s.effect.uses, s.from) } : {}),
    ...(s.effect.recharge ? { recharge: s.effect.recharge } : {}),
    source: sourceOf(s),
  }));
}

/** Weapon Mastery counts don't stack across classes — the highest applies. */
export function computeWeaponMastery(ctx: SectionContext): number {
  return ctx.acc.weaponMastery.reduce((best, w) => Math.max(best, scale(ctx, w.effect.count, w.from)), 0);
}
