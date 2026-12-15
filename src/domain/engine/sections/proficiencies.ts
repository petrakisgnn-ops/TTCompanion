import { SKILL_ABILITY, SKILLS } from '../content';
import { abilityMod } from '../scaling';
import { ABILITIES, type Ability, type DerivedSheet, type ProficiencyLevel, type Source, type Traced, type Warning } from '../types';
import { sourceOf, sumModifiers, type SectionContext } from './context';

const RANK: Record<ProficiencyLevel, number> = { none: 0, half: 1, proficient: 2, expertise: 3 };

/** Bonus a proficiency level adds: half = PB/2 rounded down, expertise = 2×PB. */
export const profBonusFor = (level: ProficiencyLevel, pb: number): number =>
  level === 'expertise' ? pb * 2 : level === 'proficient' ? pb : level === 'half' ? Math.floor(pb / 2) : 0;

interface Best { level: ProficiencyLevel; sources: Source[]; levels: ProficiencyLevel[] }

/** Highest proficiency level per key, keeping the sources that granted any level of it. */
function bestByKey(ctx: SectionContext, category: string, expand: (value: string) => string[]): Map<string, Best> {
  const out = new Map<string, Best>();
  for (const p of ctx.acc.proficiencies) {
    if (p.effect.category !== category) continue;
    const level = p.effect.level ?? 'proficient';
    for (const key of expand(p.effect.value)) {
      const cur = out.get(key) ?? { level: 'none', sources: [], levels: [] };
      out.set(key, {
        level: RANK[level] > RANK[cur.level] ? level : cur.level,
        sources: [...cur.sources, sourceOf(p)],
        levels: [...cur.levels, level],
      });
    }
  }
  // A "half" grant (Jack of All Trades) is irrelevant once a real proficiency exists — drop it from the sources.
  for (const best of out.values()) {
    if (RANK[best.level] >= RANK.proficient) best.sources = best.sources.filter((_, i) => best.levels[i] !== 'half');
  }
  return out;
}

/** Is there a real (non-half) proficiency for this key, ignoring expertise grants? */
function hasProficiency(ctx: SectionContext, category: string, key: string): boolean {
  return ctx.acc.proficiencies.some(p =>
    p.effect.category === category && p.effect.value === key && (p.effect.level ?? 'proficient') === 'proficient');
}

const sameName = (v: string) => [v];
const allSkillsOr = (v: string) => (v === '*' ? SKILLS : [v]);

export function computeProficiencies(ctx: SectionContext): {
  skills: DerivedSheet['skills'];
  saves: DerivedSheet['saves'];
  initiative: DerivedSheet['initiative'];
  passivePerception: number;
  lists: DerivedSheet['proficiencies'];
  warnings: Warning[];
} {
  const scores = ctx.scores!;
  const pb = ctx.proficiencyBonus;
  const warnings: Warning[] = [];

  const skillBest = bestByKey(ctx, 'skill', allSkillsOr);
  const skills: DerivedSheet['skills'] = {};
  for (const skill of SKILLS) {
    const ability = SKILL_ABILITY[skill];
    const best = skillBest.get(skill) ?? { level: 'none' as const, sources: [] as Source[] };
    if (best.level === 'expertise' && !hasProficiency(ctx, 'skill', skill)) {
      warnings.push({ code: 'expertiseWithoutProficiency', message: `Expertise in ${skill} without proficiency in it.` });
    }
    const extra = sumModifiers(ctx, `skill.${skill}`);
    skills[skill] = { ability, level: best.level, bonus: abilityMod(scores[ability]) + profBonusFor(best.level, pb) + extra.total, sources: [...best.sources, ...extra.sources] };
  }

  // Jack of All Trades-style "half on everything" must not touch saves: saves only take explicit grants.
  const saveBest = bestByKey(ctx, 'save', sameName);
  // Item/feature bonuses: `save` applies to all six, `save.<ability>` to one.
  const allSaves = sumModifiers(ctx, 'save');
  const saves = Object.fromEntries(ABILITIES.map((a: Ability) => {
    const best = saveBest.get(a) ?? { level: 'none' as const, sources: [] as Source[] };
    const one = sumModifiers(ctx, `save.${a}`);
    return [a, {
      level: best.level,
      bonus: abilityMod(scores[a]) + profBonusFor(best.level, pb) + allSaves.total + one.total,
      sources: [...best.sources, ...allSaves.sources, ...one.sources],
    }];
  })) as DerivedSheet['saves'];

  const initBest = bestByKey(ctx, 'initiative', () => ['initiative']).get('initiative');
  const initMods = sumModifiers(ctx, 'initiative');
  const initProf = profBonusFor(initBest?.level ?? 'none', pb);
  const initiative: Traced<number> = {
    value: abilityMod(scores.dex) + initProf + initMods.total,
    sources: [...(initBest?.sources ?? []).map(s => ({ ...s, amount: initProf })), ...initMods.sources],
  };

  const passivePerception = 10 + skills['Perception'].bonus + sumModifiers(ctx, 'passivePerception').total;

  const list = (category: 'armor' | 'weapon' | 'tool' | 'language'): Traced<string>[] => {
    const byLower = new Map<string, Traced<string>>();
    for (const p of ctx.acc.proficiencies) {
      if (p.effect.category !== category) continue;
      const k = p.effect.value.toLowerCase();
      const cur = byLower.get(k) ?? { value: p.effect.value, sources: [] };
      cur.sources.push(sourceOf(p));
      byLower.set(k, cur);
    }
    return [...byLower.values()];
  };

  return {
    skills, saves, initiative, passivePerception, warnings,
    lists: { armor: list('armor'), weapon: list('weapon'), tool: list('tool'), language: list('language') },
  };
}
