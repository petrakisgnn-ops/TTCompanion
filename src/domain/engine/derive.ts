import { collect, summarizeLevels } from './collect';
import type { ContentIndex } from './content';
import { accumulate } from './effectHandlers';
import { proficiencyBonusFor } from './scaling';
import { computeAbilities } from './sections/abilities';
import { computeArmorClass, wornGear } from './sections/armorClass';
import type { SectionContext } from './sections/context';
import { computeHitPoints } from './sections/hitPoints';
import { computeDefenses, computeResources, computeSenses, computeSpeed, computeSpells, computeWeaponMastery } from './sections/misc';
import { computeProficiencies } from './sections/proficiencies';
import { computeSpellcasting } from './sections/spellcasting';
import type { CharacterBuild, DeriveResult } from './types';

/**
 * The whole rules engine in one pure call: decisions + content → sheet, open choices, warnings.
 *
 * Order is fixed and is the only ordering rule in the codebase:
 *   collect features → accumulate effects → abilities → (everything that reads a modifier).
 *
 * Cheap enough to call on every render; memoize on (build, content) in the UI hook.
 */
export function derive(build: CharacterBuild, content: ContentIndex): DeriveResult {
  const levels = summarizeLevels(build);
  const collected = collect(build, content, levels);
  const acc = accumulate(collected.effects);

  const ctx: SectionContext = {
    build,
    content,
    acc,
    levels,
    proficiencyBonus: proficiencyBonusFor(levels.characterLevel),
    gear: wornGear({ build, content }),
  };

  const abilities = computeAbilities(ctx);
  ctx.scores = abilities.scores;

  const prof = computeProficiencies(ctx);
  const casting = computeSpellcasting(ctx);

  const warnings = [
    ...collected.warnings,
    ...prof.warnings,
    ...acc.problems.map(message => ({ code: 'unknownCustomEffect' as const, message })),
  ];

  return {
    sheet: {
      level: levels.characterLevel,
      proficiencyBonus: ctx.proficiencyBonus,
      classes: [...levels.classRefs].map(([k, ref]) => ({ ref, level: levels.classLevels.get(k) ?? 0 })),
      abilities: abilities.sheet,
      saves: prof.saves,
      skills: prof.skills,
      proficiencies: prof.lists,
      initiative: prof.initiative,
      passivePerception: prof.passivePerception,
      ac: computeArmorClass(ctx),
      hpMax: computeHitPoints(ctx),
      speed: computeSpeed(ctx),
      senses: computeSenses(ctx),
      defenses: computeDefenses(ctx),
      resources: computeResources(ctx),
      spells: computeSpells(ctx),
      weaponMasteryCount: computeWeaponMastery(ctx),
      spellcasting: casting.lines,
      spellSlots: casting.slots,
      ...(casting.pact ? { pactMagic: casting.pact } : {}),
      features: collected.active.map(a => ({
        instanceId: a.instanceId,
        featureId: a.feature.id,
        name: a.feature.name,
        origin: a.feature.origin,
        ...(a.feature.entries ? { entries: a.feature.entries } : {}),
      })),
    },
    pending: collected.pending,
    choices: collected.choices,
    warnings,
  };
}
