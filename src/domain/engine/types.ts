/**
 * Rules engine types. See plan-rules-engine.md.
 *
 * Three layers:
 *  - CharacterBuild  — what the player DECIDED (persisted). Never holds a computed value.
 *  - Content         — normalized game content: Features made of Effects and Choices.
 *  - DerivedSheet    — everything computed by `derive(build, content)`, with provenance.
 *
 * Pure TypeScript: no React, no DOM, no Dexie, no knowledge of the 5etools JSON shape.
 */
import type { Entry, RefId } from '../reference/types';

// ── Basics ───────────────────────────────────────────────────────────────────

export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export const ABILITIES: readonly Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export type AbilityScoreSet = Record<Ability, number>;

/** Proficiency strength. Higher wins when several sources grant the same thing. */
export type ProficiencyLevel = 'none' | 'half' | 'proficient' | 'expertise';

export type FeatureId = string;
/** Full, stable id of one choice instance: `<featureInstanceId>#<localChoiceId>`. */
export type ChoiceId = string;

// ── Persisted: the build ─────────────────────────────────────────────────────

/** One character level, in the order it was taken (multiclass order matters). */
export interface LevelEntry {
  classRef: RefId;
  /** HP gained this level, before CON. Ignored for the very first level (always max die). */
  hpRoll: number | 'average';
}

export interface EquippedItem {
  itemRef: RefId;
  equipped: boolean;
  /** Attuned to it. Items that require attunement only apply their effects while attuned. */
  attuned?: boolean;
}

/** A hand-made effect added by the player/DM (house rule, homebrew item, data gap). */
export interface ManualEffect {
  label: string;
  effect: Effect;
}

export interface CharacterBuild {
  edition: '5e' | '5.5e';
  /** Scores from point-buy / array / rolling, BEFORE any species, background, ASI or feat bonus. */
  abilityBase: AbilityScoreSet;
  species: RefId;
  lineage?: RefId | null;
  background: RefId;
  levels: LevelEntry[];
  /** Every choice the player made, keyed by full ChoiceId. The ONLY place choices live. */
  decisions: Record<ChoiceId, string[]>;
  equipment: EquippedItem[];
  overrides?: ManualEffect[];
}

// ── Content ──────────────────────────────────────────────────────────────────

export type OriginKind = 'species' | 'lineage' | 'background' | 'class' | 'subclass' | 'feat' | 'optional' | 'item' | 'override';

/**
 * A number that may depend on the character. `scope: 'class'` reads the level of the class that
 * owns the feature (a Fighter 5 / Rogue 3 has Fighter features scaled by 5); `'character'` reads
 * total level.
 */
export type ScalingValue =
  | number
  | { kind: 'byLevel'; scope?: 'class' | 'character'; table: number[] }
  /** amount × floor(level / divisor) — "half your Paladin level" is { amount: 1, divisor: 2 }. */
  | { kind: 'perLevel'; scope?: 'class' | 'character'; amount: number; divisor?: number }
  /** Sum of parts, floored at `min` ("Paladin level / 2 + CHA mod, minimum 1"). */
  | { kind: 'sum'; parts: ScalingValue[]; min?: number }
  | { kind: 'abilityMod'; ability: Ability; min?: number; plus?: number }
  | { kind: 'proficiencyBonus'; multiplier?: number };

export type Recharge = 'shortRest' | 'longRest' | 'dawn' | 'manual';

/** When a conditional modifier applies (all listed must hold). */
export type EffectCondition = 'wearingArmor' | 'notWearingArmor' | 'notWearingHeavyArmor' | 'noShield';

export type ProficiencyCategory = 'skill' | 'save' | 'armor' | 'weapon' | 'tool' | 'language' | 'initiative';

/**
 * `hpMax` with a perLevel value covers Tough, Dwarven Toughness, Draconic Resilience.
 * `save` adds to every saving throw, `save.<ability>` to one; `spellAttack` / `spellSaveDc` to every
 * spellcasting line (Staff of Power, Robe of the Archmagi, Rod of the Pact Keeper).
 */
export type ModifierTarget =
  | 'ac' | 'initiative' | 'hpMax' | 'passivePerception' | `speed.${string}`
  | 'save' | `save.${Ability}` | 'spellAttack' | 'spellSaveDc'
  /** Bonus to one skill's checks ("skill.Arcana") — Thaumaturge, Magician, Otherworldly Glamour. */
  | `skill.${string}`;

/** What an item does while worn/wielded (and attuned, if it needs to be). */
export interface ItemEffects {
  effects: Effect[];
  requiresAttunement: boolean;
}

/**
 * The closed set of effect primitives. Adding a kind = add it here + register a handler
 * (effectHandlers.ts). Anything too odd for these goes through `custom`.
 */
export type Effect =
  | { kind: 'abilityScore'; ability: Ability; op: 'add' | 'setMin'; value: number; cap?: number }
  | { kind: 'proficiency'; category: ProficiencyCategory; value: string; level?: ProficiencyLevel }
  | { kind: 'acFormula'; label: string; base: number; abilities: Ability[]; allowsShield: boolean }
  | { kind: 'modifier'; target: ModifierTarget; value: ScalingValue; conditions?: EffectCondition[] }
  | { kind: 'speed'; mode: string; value: number }
  /** `orIncrease`: if the character already has this sense from elsewhere, extend it by this much instead (Umbral Sight). */
  | { kind: 'sense'; sense: string; range: number; orIncrease?: number }
  | { kind: 'defense'; type: DefenseType; value: string }
  | { kind: 'resource'; id: string; label: string; max: ScalingValue; recharge: Recharge; shortRestRegain?: ScalingValue }
  | SpellEffect
  | SpellcastingEffect
  | { kind: 'weaponMastery'; count: ScalingValue }
  | { kind: 'custom'; handlerId: string; params?: Record<string, unknown> };

export type DefenseType = 'resistance' | 'immunity' | 'vulnerability' | 'conditionImmunity';

/** `spellbook`: written in a Wizard's spellbook — preparable, not castable until prepared. */
export type SpellGrantMode = 'known' | 'alwaysPrepared' | 'innate' | 'expanded' | 'spellbook';

/**
 * A granted spell. `ability: 'choice'` = the pick of the `spellAbility` choice on the same feature
 * ("Intelligence, Wisdom, or Charisma is your spellcasting ability for these spells").
 * `minLevel` gates one spell inside a feature (Drow: Faerie Fire at 3, Darkness at 5) — class level
 * for class-owned features, character level otherwise.
 */
export interface SpellEffect {
  kind: 'spell';
  spell: RefId;
  mode: SpellGrantMode;
  ability?: Ability | 'choice';
  minLevel?: number;
  uses?: ScalingValue;
  recharge?: Recharge;
}

export type CasterProgression = 'full' | '1/2' | '1/3' | 'artificer' | 'pact';

/**
 * A class's (or caster subclass's) Spellcasting / Pact Magic feature.
 * Single-classed, slots come from the class's own table (`slotTable`, one row per class level);
 * multiclassed, every non-pact caster feeds the shared multiclass table by its progression.
 */
export interface SpellcastingEffect {
  kind: 'spellcasting';
  classRef: RefId;
  ability: Ability;
  progression: CasterProgression;
  slotTable?: number[][];
  /** Pact Magic, one row per class level: [slot count, slot level]. */
  pactTable?: [number, number][];
  cantrips?: ScalingValue;
  prepared?: ScalingValue;
  known?: ScalingValue;
  /** Prepares from a spellbook (Wizard) rather than from the whole class list. */
  spellbook?: boolean;
}

/** Local id of the choice that `ability: 'choice'` reads. */
export const SPELL_ABILITY_CHOICE = 'spellAbility';

export interface ChoiceOption {
  id: string;
  label: string;
  /** Inline effects granted when picked (e.g. a skill proficiency). */
  effects?: Effect[];
  /** Whole features granted when picked (a subclass, a feat, a fighting style). They may hold choices of their own. */
  features?: FeatureId[];
}

/** Dynamic option lists, resolved by the ContentIndex (e.g. "any skill", "any General feat"). */
export type OptionQuery =
  | { query: 'skill'; from?: string[]; level?: ProficiencyLevel }
  /** `extra` options are listed before the feats (the 2014 "Ability Score Improvement" instead of a feat). */
  | { query: 'feat'; categories?: string[]; extra?: ChoiceOption[] }
  | { query: 'subclass'; classRef: RefId }
  /** 5etools spell filter ("level=0|class=Wizard"); each option grants `grant` for the picked spell. */
  | { query: 'spell'; filter: string; grant: Omit<SpellEffect, 'kind' | 'spell'> };

export interface ChoiceDef {
  /** Local id, unique within its feature ("skills", "asi", "subclass"). */
  id: string;
  prompt: string;
  count: ScalingValue;
  options: ChoiceOption[] | OptionQuery;
  /** Same option may be picked more than once (background +2/+1: pick STR twice). */
  allowDuplicates?: boolean;
  /** With allowDuplicates: max times one option can be picked. */
  maxPerOption?: number;
  /** Local ids of sibling choices on the same feature whose picks may not be repeated here (+2 to one, +1 to ANOTHER). */
  distinctFrom?: string[];
  /** Level gate for this choice alone (class level for class-owned features, else character level). */
  minLevel?: number;
}

export interface Feature {
  id: FeatureId;
  name: string;
  /** For subclass features, `classRef` names the class the subclass belongs to. */
  origin: { kind: OriginKind; ref: RefId; classRef?: RefId };
  /** Level gate. Class/subclass features: class level. Everything else: character level. */
  level?: number;
  /** Class features only: granted only for the starting class / only when multiclassing into it. */
  when?: 'startingClass' | 'multiclass';
  effects: Effect[];
  choices: ChoiceDef[];
  /** Features always granted with this one (a background's origin feat). */
  grants?: FeatureId[];
  /** Set on sub-features: only reachable through their parent, never listed as an origin's root. */
  parent?: FeatureId;
  /** While this feature is active, these features are suppressed (a lineage's scores replacing its species'). */
  replaces?: FeatureId[];
  entries?: Entry[];
}

export interface ClassDef {
  ref: RefId;
  hitDie: number;
}

// ── Derived ──────────────────────────────────────────────────────────────────

/** Where a value came from. `featureInstanceId` is stable and can be shown as a tooltip. */
export interface Source {
  featureInstanceId: string;
  label: string;
  amount?: number;
}

export interface Traced<T> {
  value: T;
  sources: Source[];
}

export interface SkillLine {
  ability: Ability;
  bonus: number;
  level: ProficiencyLevel;
  sources: Source[];
}

export interface ResourceLine {
  id: string;
  label: string;
  max: number;
  recharge: Recharge;
  shortRestRegain?: number;
  source: Source;
}

export interface SpellGrantLine {
  spell: RefId;
  mode: SpellGrantMode;
  ability?: Ability;
  uses?: number;
  recharge?: Recharge;
  source: Source;
}

export interface SpellcastingLine {
  classRef: RefId;
  ability: Ability;
  progression: CasterProgression;
  saveDc: number;
  attackBonus: number;
  /** Prepares from a spellbook (Wizard) rather than from the whole class list. */
  spellbook?: boolean;
  /** Item/feature modifiers already included in saveDc / attackBonus. */
  saveDcSources?: Source[];
  attackSources?: Source[];
  cantrips?: number;
  prepared?: number;
  known?: number;
  source: Source;
}

export interface ActiveFeatureLine {
  instanceId: string;
  featureId: FeatureId;
  name: string;
  origin: Feature['origin'];
  entries?: Entry[];
}

export interface DerivedSheet {
  level: number;
  proficiencyBonus: number;
  classes: { ref: RefId; level: number }[];
  abilities: Record<Ability, Traced<number> & { mod: number }>;
  saves: Record<Ability, { bonus: number; level: ProficiencyLevel; sources: Source[] }>;
  skills: Record<string, SkillLine>;
  proficiencies: Record<'armor' | 'weapon' | 'tool' | 'language', Traced<string>[]>;
  initiative: Traced<number>;
  passivePerception: number;
  ac: Traced<number> & { formula: string };
  hpMax: Traced<number>;
  speed: Record<string, Traced<number>>;
  senses: Record<string, number>;
  defenses: Record<DefenseType, Traced<string>[]>;
  resources: ResourceLine[];
  spells: SpellGrantLine[];
  weaponMasteryCount: number;
  spellcasting: SpellcastingLine[];
  /** Slots per spell level (index 0 = 1st level), Pact Magic excluded. */
  spellSlots: number[];
  pactMagic?: { slots: number; slotLevel: number };
  features: ActiveFeatureLine[];
}

export interface PendingChoice {
  choiceId: ChoiceId;
  prompt: string;
  /** Total picks required and how many are still missing. */
  count: number;
  remaining: number;
  options: ChoiceOption[];
  allowDuplicates: boolean;
  maxPerOption?: number;
  /** The feature that asks (for grouping the wizard: species step, class step, …). */
  featureInstanceId: string;
  origin: Feature['origin'];
}

/** Every active choice, decided or not — what a UI lists so decisions can be reviewed and changed. */
export interface ActiveChoice extends PendingChoice {
  /** Accepted picks (invalid ones are dropped and reported as warnings). */
  picked: string[];
}

export type WarningCode =
  | 'orphanDecision'      // a decision whose choice is no longer active (level removed, subclass changed)
  | 'unknownOption'       // a picked option id the content doesn't offer
  | 'tooManyPicks'
  | 'duplicatePick'
  | 'unknownFeature'      // content references a feature id that doesn't exist
  | 'unknownClass'
  | 'unknownCustomEffect'
  | 'expertiseWithoutProficiency'
  | 'attunementLimit';    // more than three items attuned

export interface Warning {
  code: WarningCode;
  message: string;
  choiceId?: ChoiceId;
}

export interface DeriveResult {
  sheet: DerivedSheet;
  pending: PendingChoice[];
  choices: ActiveChoice[];
  warnings: Warning[];
}
