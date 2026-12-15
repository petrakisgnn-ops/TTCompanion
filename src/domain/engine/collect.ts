import { refKey, type RefId } from '../reference/types';
import type { ContentIndex } from './content';
import { resolveScaling, proficiencyBonusFor } from './scaling';
import { ABILITIES, SPELL_ABILITY_CHOICE, type Ability, type ActiveChoice, type CharacterBuild, type ChoiceDef, type ChoiceId, type Effect, type Feature, type PendingChoice, type Warning } from './types';

/** A feature that is active on this character, with the context its numbers scale by. */
export interface ActiveFeature {
  /** Path-based id: stable as long as the decisions that led here are stable. */
  instanceId: string;
  feature: Feature;
  /** refKey of the owning class, for class/subclass features (and anything granted through them). */
  classKey?: string;
}

/** One effect plus where it came from. */
export interface SourcedEffect {
  effect: Effect;
  from: ActiveFeature;
  label: string;
}

export interface CollectResult {
  active: ActiveFeature[];
  effects: SourcedEffect[];
  pending: PendingChoice[];
  choices: ActiveChoice[];
  warnings: Warning[];
  /** Every ChoiceId that is active, decided or not — used to flag orphan decisions. */
  activeChoiceIds: Set<ChoiceId>;
}

export interface LevelSummary {
  characterLevel: number;
  /** class refKey → level in that class */
  classLevels: Map<string, number>;
  classRefs: Map<string, RefId>;
  startingClassKey?: string;
}

export const choiceIdOf = (featureInstanceId: string, choice: ChoiceDef): ChoiceId => `${featureInstanceId}#${choice.id}`;

export function summarizeLevels(build: CharacterBuild): LevelSummary {
  const classLevels = new Map<string, number>();
  const classRefs = new Map<string, RefId>();
  for (const l of build.levels) {
    const k = refKey(l.classRef);
    classLevels.set(k, (classLevels.get(k) ?? 0) + 1);
    if (!classRefs.has(k)) classRefs.set(k, l.classRef);
  }
  return {
    characterLevel: build.levels.length,
    classLevels,
    classRefs,
    startingClassKey: build.levels[0] ? refKey(build.levels[0].classRef) : undefined,
  };
}

const MAX_DEPTH = 12;

/**
 * Walks every source of features on the character — species, lineage, background, class levels,
 * overrides — and, recursively, every feature granted through a decision. Produces the active
 * features, their effects (with provenance), the still-open choices and any warnings.
 *
 * This is the ONLY place that decides "what does this character have". Nothing is ever
 * written back into the build.
 */
export function collect(build: CharacterBuild, content: ContentIndex, levels: LevelSummary): CollectResult {
  const active: ActiveFeature[] = [];
  const effects: SourcedEffect[] = [];
  const pending: PendingChoice[] = [];
  const choices: ActiveChoice[] = [];
  const warnings: Warning[] = [];
  const activeChoiceIds = new Set<ChoiceId>();
  const seen = new Set<string>();

  const levelFor = (classKey?: string) =>
    classKey ? (levels.classLevels.get(classKey) ?? 0) : levels.characterLevel;

  /** `ability: 'choice'` on a spell → the pick of the owning feature's spellAbility choice. */
  const resolveEffect = (effect: Effect, ownerInstanceId: string): Effect => {
    if (effect.kind !== 'spell' || effect.ability !== 'choice') return effect;
    const pick = build.decisions[`${ownerInstanceId}#${SPELL_ABILITY_CHOICE}`]?.[0];
    const ability = (ABILITIES as readonly string[]).includes(pick ?? '') ? (pick as Ability) : undefined;
    return { ...effect, ability };
  };

  let suppressed = new Set<string>();

  const isGateOpen = (f: Feature, classKey?: string): boolean => {
    if (f.level !== undefined && levelFor(classKey) < f.level) return false;
    if (f.when && classKey) {
      const starting = classKey === levels.startingClassKey;
      if (f.when === 'startingClass' && !starting) return false;
      if (f.when === 'multiclass' && starting) return false;
    }
    return true;
  };

  const visit = (feature: Feature, instanceId: string, classKey: string | undefined, depth: number): void => {
    if (depth > MAX_DEPTH || seen.has(instanceId)) return;
    if (suppressed.has(feature.id) || !isGateOpen(feature, classKey)) return;
    seen.add(instanceId);

    const af: ActiveFeature = { instanceId, feature, classKey };
    active.push(af);
    for (const effect of feature.effects) effects.push({ effect: resolveEffect(effect, instanceId), from: af, label: feature.name });

    for (const fid of feature.grants ?? []) {
      const granted = content.getFeature(fid);
      if (granted) visit(granted, `${instanceId}/${fid}`, classKey, depth + 1);
      else warnings.push({ code: 'unknownFeature', message: `Content is missing feature "${fid}" (granted by ${feature.name}).` });
    }
    for (const choice of feature.choices) visitChoice(af, choice, depth);
  };

  const visitChoice = (af: ActiveFeature, choice: ChoiceDef, depth: number): void => {
    if (choice.minLevel !== undefined && levelFor(af.classKey) < choice.minLevel) return;
    const choiceId = choiceIdOf(af.instanceId, choice);
    const takenBySiblings = new Set((choice.distinctFrom ?? []).flatMap(local => build.decisions[`${af.instanceId}#${local}`] ?? []));
    activeChoiceIds.add(choiceId);
    const options = content.resolveOptions(choice);
    const byId = new Map(options.map(o => [o.id, o]));

    let count = 0;
    try {
      count = resolveScaling(choice.count, {
        classLevel: levelFor(af.classKey),
        characterLevel: levels.characterLevel,
        proficiencyBonus: proficiencyBonusFor(levels.characterLevel),
      });
    } catch {
      warnings.push({ code: 'unknownOption', choiceId, message: `Choice "${choice.prompt}" has a count that can't be resolved before ability scores.` });
    }

    const picks = build.decisions[choiceId] ?? [];
    const accepted: string[] = [];
    const timesPicked = new Map<string, number>();

    for (const pick of picks) {
      const option = byId.get(pick);
      if (!option) {
        warnings.push({ code: 'unknownOption', choiceId, message: `"${pick}" is not an option for "${choice.prompt}".` });
        continue;
      }
      if (takenBySiblings.has(pick)) {
        warnings.push({ code: 'duplicatePick', choiceId, message: `"${option.label}" is already picked for a related choice.` });
        continue;
      }
      const n = (timesPicked.get(pick) ?? 0) + 1;
      const limit = choice.allowDuplicates ? (choice.maxPerOption ?? Infinity) : 1;
      if (n > limit) {
        warnings.push({ code: 'duplicatePick', choiceId, message: `"${option.label}" picked too many times for "${choice.prompt}".` });
        continue;
      }
      if (accepted.length >= count) {
        warnings.push({ code: 'tooManyPicks', choiceId, message: `"${choice.prompt}" allows ${count}; extra pick "${option.label}" ignored.` });
        continue;
      }
      timesPicked.set(pick, n);
      accepted.push(pick);

      // Each pick is its own instance, so the same option picked twice stacks (+1 STR twice = +2).
      const pickInstance = `${choiceId}=${pick}@${n}`;
      if (option.effects?.length) {
        const synthetic: Feature = {
          id: pickInstance,
          name: `${af.feature.name}: ${option.label}`,
          origin: af.feature.origin,
          effects: option.effects,
          choices: [],
        };
        const sf: ActiveFeature = { instanceId: pickInstance, feature: synthetic, classKey: af.classKey };
        for (const effect of option.effects) effects.push({ effect: resolveEffect(effect, af.instanceId), from: sf, label: synthetic.name });
      }
      for (const fid of option.features ?? []) {
        const granted = content.getFeature(fid);
        if (!granted) {
          warnings.push({ code: 'unknownFeature', choiceId, message: `Content is missing feature "${fid}".` });
          continue;
        }
        // Granted features keep the class context (a subclass's level-7 feature waits for class level 7).
        visit(granted, n > 1 ? `${choiceId}/${fid}@${n}` : `${choiceId}/${fid}`, af.classKey, depth + 1);
      }
    }

    const info: PendingChoice = {
      choiceId,
      prompt: choice.prompt,
      count,
      remaining: Math.max(0, count - accepted.length),
      options,
      allowDuplicates: !!choice.allowDuplicates,
      maxPerOption: choice.maxPerOption,
      featureInstanceId: af.instanceId,
      origin: af.feature.origin,
    };
    if (count > 0) choices.push({ ...info, picked: accepted });
    if (accepted.length < count) pending.push(info);
  };

  // Roots, in a fixed order so provenance lists read naturally.
  const roots: [Feature[], string | undefined][] = [
    [content.featuresOf('species', build.species), undefined],
    [build.lineage ? content.featuresOf('lineage', build.lineage) : [], undefined],
    [content.featuresOf('background', build.background), undefined],
  ];
  for (const [classKey, ref] of levels.classRefs) {
    if (!content.getClass(ref)) {
      warnings.push({ code: 'unknownClass', message: `Content is missing class "${ref.name}" (${ref.source}).` });
      continue;
    }
    roots.push([content.featuresOf('class', ref), classKey]);
  }
  // A root that replaces another (a lineage's ability scores replacing its species') wins before anything is visited.
  suppressed = new Set(roots.flatMap(([features, classKey]) => features.filter(f => isGateOpen(f, classKey)).flatMap(f => f.replaces ?? [])));
  for (const [features, classKey] of roots) {
    for (const f of features) visit(f, f.id, classKey, 0);
  }

  // Equipped items. Items that need attunement apply only while attuned — at most three; any
  // beyond that (an imported or hand-edited record) are ignored, in inventory order, with a warning.
  let attuned = 0;
  build.equipment.forEach((item, i) => {
    if (!item.equipped) return;
    const fx = content.itemEffects(item.itemRef);
    if (!fx?.effects.length || (fx.requiresAttunement && !item.attuned)) return;
    if (fx.requiresAttunement && ++attuned > 3) return;
    const feature: Feature = {
      id: `item:${i}`,
      name: item.itemRef.name,
      origin: { kind: 'item', ref: item.itemRef },
      effects: fx.effects,
      choices: [],
    };
    visit(feature, feature.id, undefined, 0);
  });
  if (attuned > 3) {
    warnings.push({ code: 'attunementLimit', message: `Attuned to ${attuned} items — only the first three work; a character can be attuned to at most three.` });
  }

  (build.overrides ?? []).forEach((o, i) => {
    const feature: Feature = {
      id: `override:${i}`,
      name: o.label,
      origin: { kind: 'override', ref: { name: o.label, source: 'MANUAL' } },
      effects: [o.effect],
      choices: [],
    };
    visit(feature, feature.id, undefined, 0);
  });

  for (const choiceId of Object.keys(build.decisions)) {
    if (!activeChoiceIds.has(choiceId)) {
      warnings.push({ code: 'orphanDecision', choiceId, message: `Saved choice "${choiceId}" no longer applies to this character.` });
    }
  }

  return { active, effects, pending, choices, warnings, activeChoiceIds };
}
