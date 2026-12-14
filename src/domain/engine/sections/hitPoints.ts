import { refKey } from '../../reference/types';
import { abilityMod } from '../scaling';
import type { Source, Traced } from '../types';
import { sumModifiers, type SectionContext } from './context';

/** Fixed HP per level ("take the average"): half the die + 1. */
export const averageHitDie = (hitDie: number): number => hitDie / 2 + 1;

/**
 * Max HP: first character level = max hit die of the starting class; every later level = roll
 * or average of THAT level's class die. CON mod is added per level (each level gains at least 1),
 * so a CON change re-flows automatically — nothing to "retroactively" patch. Then `hpMax`
 * modifiers (Tough, Dwarven Toughness, Draconic Resilience).
 */
export function computeHitPoints(ctx: SectionContext): Traced<number> {
  const con = abilityMod(ctx.scores!.con);
  let total = 0;
  const byClass = new Map<string, number>();

  ctx.build.levels.forEach((lvl, i) => {
    const def = ctx.content.getClass(lvl.classRef);
    if (!def) return;
    const die = i === 0 ? def.hitDie : lvl.hpRoll === 'average' ? averageHitDie(def.hitDie) : lvl.hpRoll;
    const gained = Math.max(1, die + con);
    total += gained;
    const k = refKey(lvl.classRef);
    byClass.set(k, (byClass.get(k) ?? 0) + gained);
  });

  const sources: Source[] = [...byClass].map(([k, amount]) => ({
    featureInstanceId: `levels:${k}`,
    label: `${ctx.levels.classRefs.get(k)?.name ?? k} levels (incl. CON)`,
    amount,
  }));
  const mods = sumModifiers(ctx, 'hpMax');
  return { value: total + mods.total, sources: [...sources, ...mods.sources] };
}
