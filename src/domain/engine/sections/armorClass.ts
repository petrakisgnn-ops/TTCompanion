import { abilityMod } from '../scaling';
import type { DerivedSheet, Source } from '../types';
import { sourceOf, sumModifiers, type SectionContext, type WornGear } from './context';
import { refKey } from '../../reference/types';

/** Finds worn body armor and shield among equipped items (best AC of each if several are flagged). */
export function wornGear(ctx: Pick<SectionContext, 'build' | 'content'>): WornGear {
  const gear: WornGear = {};
  for (const item of ctx.build.equipment) {
    if (!item.equipped) continue;
    const stats = ctx.content.armor(item.itemRef);
    if (!stats) continue;
    const entry = { name: item.itemRef.name, stats, key: refKey(item.itemRef) };
    const total = (s: typeof stats) => s.ac + (s.bonus ?? 0);
    if (stats.kind === 'shield') {
      if (!gear.shield || total(stats) > total(gear.shield.stats)) gear.shield = entry;
    } else if (!gear.armor || total(stats) > total(gear.armor.stats)) {
      gear.armor = entry;
    }
  }
  return gear;
}

interface Candidate { label: string; value: number; sources: Source[] }

/**
 * AC = best of the formulas available (worn armor, or — unarmored — 10 + DEX and every
 * `acFormula` effect such as Unarmored Defense), then shield, then `ac` modifiers.
 * Formulas that forbid a shield (Monk) drop out while one is carried.
 */
export function computeArmorClass(ctx: SectionContext): DerivedSheet['ac'] {
  const scores = ctx.scores!;
  const dex = abilityMod(scores.dex);
  const { armor, shield } = ctx.gear;
  const candidates: Candidate[] = [];

  if (armor) {
    const s = armor.stats;
    const dexPart = s.dexCap === undefined ? dex : Math.min(dex, s.dexCap);
    candidates.push({ label: armor.name, value: s.ac + dexPart + (s.bonus ?? 0), sources: [{ featureInstanceId: 'equipment', label: armor.name, amount: s.ac + (s.bonus ?? 0) }] });
  } else {
    candidates.push({ label: 'Unarmored', value: 10 + dex, sources: [] });
    for (const f of ctx.acc.acFormulas) {
      if (shield && !f.effect.allowsShield) continue;
      const value = f.effect.base + f.effect.abilities.reduce((sum, a) => sum + abilityMod(scores[a]), 0);
      candidates.push({ label: f.effect.label, value, sources: [sourceOf(f, value)] });
    }
  }

  const best = candidates.reduce((a, b) => (b.value > a.value ? b : a));
  let value = best.value;
  const sources = [...best.sources];

  if (shield) {
    const s = shield.stats.ac + (shield.stats.bonus ?? 0);
    value += s;
    sources.push({ featureInstanceId: 'equipment', label: shield.name, amount: s });
  }

  const mods = sumModifiers(ctx, 'ac');
  return { value: value + mods.total, formula: best.label, sources: [...sources, ...mods.sources] };
}
