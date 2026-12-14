import { abilityMod } from '../scaling';
import { ABILITIES, type Ability, type AbilityScoreSet, type DerivedSheet, type Source } from '../types';
import { sourceOf, type SectionContext } from './context';

const DEFAULT_CAP = 20;

/**
 * Final ability scores: base → every `add` in collection order (each respecting its own cap,
 * default 20, and never lowering a score already above it) → `setMin` (Belt of Giant Strength,
 * Headband of Intellect: "becomes X unless already higher").
 */
export function computeAbilities(ctx: SectionContext): { scores: AbilityScoreSet; sheet: DerivedSheet['abilities'] } {
  const scores = { ...ctx.build.abilityBase };
  const sources: Record<Ability, Source[]> = { str: [], dex: [], con: [], int: [], wis: [], cha: [] };

  for (const op of ctx.acc.abilityOps) {
    if (op.effect.op !== 'add') continue;
    const a = op.effect.ability;
    const cap = op.effect.cap ?? DEFAULT_CAP;
    const before = scores[a];
    scores[a] = Math.max(before, Math.min(cap, before + op.effect.value));
    sources[a].push(sourceOf(op, scores[a] - before));
  }
  for (const op of ctx.acc.abilityOps) {
    if (op.effect.op !== 'setMin') continue;
    const a = op.effect.ability;
    if (op.effect.value > scores[a]) {
      sources[a].push(sourceOf(op, op.effect.value - scores[a]));
      scores[a] = op.effect.value;
    }
  }

  const sheet = Object.fromEntries(
    ABILITIES.map(a => [a, { value: scores[a], mod: abilityMod(scores[a]), sources: sources[a] }]),
  ) as DerivedSheet['abilities'];
  return { scores, sheet };
}
