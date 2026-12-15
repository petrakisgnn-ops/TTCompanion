/**
 * Shared "raw record → root feature + one sub-feature per grant key" compiler, used for
 * species, lineages, backgrounds, feats, optional features and subclasses.
 */
import type { Entry, RefId } from '../../domain/reference/types';
import type { DefenseType, Feature, OriginKind } from '../../domain/engine';
import { compileAdditionalSpells } from './additionalSpells';
import {
  compileAbility, compileArmor, compileDefenses, compileExpertise, compileFeatsGrant, compileLanguages, compileSaves,
  compileSense, compileSensesBlock, compileSkills, compileSkillToolLanguage, compileSpeed, compileTools, compileWeapons,
  type BlockCompiler,
} from './grants';
import { rootId } from './ids';
import { PATCHES } from './patches';
import { ChoiceIds, emptyPiece, isRaw, mergePieces, type Piece, type Raw } from './piece';

export interface CoverageItem { featureId: string; key: string; detail: string }

/** Collects compiled features and the coverage report across compilers. */
export class CompileSink {
  readonly features: Feature[] = [];
  readonly unsupported: CoverageItem[] = [];
  readonly descriptionOnly: string[] = [];
  readonly patched: string[] = [];

  add(feature: Feature): Feature {
    // A class's copy of another class's feature ("…@class:death knight|wow") gets the original's patch.
    const patch = PATCHES[feature.id] ?? PATCHES[feature.id.replace(/@class:[^/]*$/, '')];
    if (patch) {
      this.patched.push(feature.id);
      feature.effects = [...feature.effects, ...(patch.effects ?? [])];
      feature.choices = [...feature.choices, ...(patch.choices ?? [])];
    }
    this.features.push(feature);
    return feature;
  }
}

/** Grant keys that hold an array of alternative blocks. */
const BLOCK_KEYS: [string, string, BlockCompiler][] = [
  ['ability', 'Ability Scores', compileAbility],
  ['skillProficiencies', 'Skills', compileSkills],
  ['languageProficiencies', 'Languages', compileLanguages],
  ['toolProficiencies', 'Tools', compileTools],
  ['weaponProficiencies', 'Weapons', compileWeapons],
  ['armorProficiencies', 'Armor', compileArmor],
  ['savingThrowProficiencies', 'Saving Throws', compileSaves],
  ['expertise', 'Expertise', compileExpertise],
  ['skillToolLanguageProficiencies', 'Proficiencies', compileSkillToolLanguage],
  ['feats', 'Feat', compileFeatsGrant],
  ['senses', 'Senses', compileSensesBlock],
];

const DEFENSE_KEYS: [string, DefenseType, string][] = [
  ['resist', 'resistance', 'Resistances'],
  ['immune', 'immunity', 'Immunities'],
  ['vulnerable', 'vulnerability', 'Vulnerabilities'],
  ['conditionImmune', 'conditionImmunity', 'Condition Immunities'],
];

const SENSE_KEYS = ['darkvision', 'blindsight', 'tremorsense', 'truesight'];

/** Keys known not to be mechanical (or handled elsewhere) — kept out of the coverage report. */
const IGNORED_KEYS = new Set([
  'name', 'source', 'page', 'entries', 'hasFluff', 'hasFluffImages', 'soundClip', 'heightAndWeight', 'age', 'srd', 'srd52',
  'basicRules', 'basicRules2024', 'otherSources', 'additionalSources', 'reprintedAs', '_versions', 'sizeEntry', 'edition',
  'traitTags', 'creatureTypes', 'creatureTypeTags', 'size', 'lineage', 'raceName', 'raceSource', 'overwrite', '_copy',
  '_resolvedFrom', 'alias', 'startingEquipment', 'fromFeature', 'prerequisite', 'category', 'repeatable', 'repeatableHidden',
  'optionalfeatureProgression', 'bonusSenses', 'featureType', 'consumes', 'isClassFeatureVariant', 'shortName', 'className',
  'classSource', 'subclassFeatures', 'subclassTableGroups', 'casterProgression', 'spellcastingAbility', 'cantripProgression',
  'spellsKnownProgression', 'spellsKnownProgressionFixed', 'preparedSpells', 'preparedSpellsProgression', 'preparedSpellsChange',
  '_preserve', 'isReprinted', 'spellsKnownProgressionFixedByLevel', 'hasRefs', 'fluff', 'featProgression',
]);

export interface EntityOptions {
  /** Defaults to rootId(kind, ref). */
  id?: string;
  /** Extra origin data (subclasses carry `classRef`). */
  classRef?: RefId;
  extra?: Partial<Feature>;
}

/** Spells named without a source default to the 2024 book for 2024 content, else PHB (5etools convention). */
export function defaultSpellSource(entitySource: string): string {
  return ['XPHB', 'XDMG', 'XMM'].includes(entitySource.toUpperCase()) ? 'XPHB' : 'PHB';
}

/** Compiles one entity into root + per-key sub-features (all added to the sink). Returns the root. */
export function compileEntity(sink: CompileSink, kind: OriginKind, ref: RefId, displayName: string, record: Raw, opts: EntityOptions = {}): Feature {
  const id = opts.id ?? rootId(kind, ref);
  const origin = { kind, ref, ...(opts.classRef ? { classRef: opts.classRef } : {}) };
  const subIds: string[] = [];

  const addSub = (grantKey: string, label: string, piece: Piece, variants?: { label: string; piece: Piece }[]) => {
    const subId = `${id}#${grantKey}`;
    for (const u of piece.unsupported) sink.unsupported.push({ featureId: subId, key: grantKey, detail: u });
    const sub: Feature = {
      id: subId, parent: id, name: `${displayName} — ${label}`, origin,
      effects: piece.effects, choices: piece.choices, ...(piece.grants.length ? { grants: piece.grants } : {}),
    };
    if (variants) {
      sub.choices = [...sub.choices, {
        id: 'variant', prompt: `${label}: choose one option`, count: 1,
        options: variants.map((v, i) => ({ id: `${i}`, label: v.label, features: [`${subId}~${i}`] })),
      }];
      variants.forEach((v, i) => {
        for (const u of v.piece.unsupported) sink.unsupported.push({ featureId: `${subId}~${i}`, key: grantKey, detail: u });
        sink.add({
          id: `${subId}~${i}`, parent: subId, name: `${displayName} — ${label}: ${v.label}`, origin,
          effects: v.piece.effects, choices: v.piece.choices, ...(v.piece.grants.length ? { grants: v.piece.grants } : {}),
        });
      });
    }
    if (sub.effects.length || sub.choices.length || sub.grants?.length) { sink.add(sub); subIds.push(subId); }
  };

  const blocksOf = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isRaw) : isRaw(v) ? [v] : []);

  for (const [k, label, compile] of BLOCK_KEYS) {
    const blocks = blocksOf(record[k]);
    if (!blocks.length) continue;
    if (blocks.length === 1) { addSub(k, label, compile(blocks[0], new ChoiceIds())); continue; }
    addSub(k, label, emptyPiece(), blocks.map((b, i) => ({ label: variantLabel(k, b, i), piece: compile(b, new ChoiceIds()) })));
  }

  const spellBlocks = blocksOf(record.additionalSpells);
  const spellSource = defaultSpellSource(ref.source);
  if (spellBlocks.length === 1) {
    addSub('additionalSpells', 'Spells', compileAdditionalSpells(spellBlocks[0], new ChoiceIds(), spellSource));
  } else if (spellBlocks.length > 1) {
    addSub('additionalSpells', 'Spells', emptyPiece(), spellBlocks.map((b, i) => ({
      label: typeof b.name === 'string' ? b.name : `Option ${i + 1}`,
      piece: compileAdditionalSpells(b, new ChoiceIds(), spellSource),
    })));
  }

  const ids = new ChoiceIds();
  for (const [k, type, label] of DEFENSE_KEYS) {
    if (record[k] !== undefined && record[k] !== null) addSub(k, label, compileDefenses(type, record[k], ids));
  }
  const senses = mergePieces(...SENSE_KEYS.map(s => compileSense(s, record[s])));
  if (senses.effects.length) addSub('senses-innate', 'Senses', senses);
  if (record.speed !== undefined) addSub('speed', 'Speed', compileSpeed(record.speed));

  for (const k of Object.keys(record)) {
    const known = IGNORED_KEYS.has(k) || BLOCK_KEYS.some(([b]) => b === k) || DEFENSE_KEYS.some(([d]) => d === k)
      || SENSE_KEYS.includes(k) || k === 'additionalSpells' || k === 'speed';
    if (!known) sink.unsupported.push({ featureId: id, key: k, detail: 'key not compiled' });
  }

  const { grants: extraGrants, ...extra } = opts.extra ?? {};
  const grants = [...subIds, ...(extraGrants ?? [])];
  const root = sink.add({
    id, name: displayName, origin,
    effects: [],
    choices: [],
    ...(grants.length ? { grants } : {}),
    ...(Array.isArray(record.entries) ? { entries: record.entries as Entry[] } : {}),
    ...extra,
  });
  if (!root.effects.length && !root.choices.length && !root.grants?.length) sink.descriptionOnly.push(id);
  return root;
}

function variantLabel(key: string, block: Raw, i: number): string {
  if (key === 'ability' && isRaw(block.choose) && isRaw(block.choose.weighted) && Array.isArray(block.choose.weighted.weights)) {
    return (block.choose.weighted.weights as number[]).map(w => `+${w}`).join(' / ');
  }
  if (key === 'ability' && isRaw(block.choose)) {
    const amount = typeof block.choose.amount === 'number' ? block.choose.amount : 1;
    const count = typeof block.choose.count === 'number' ? block.choose.count : 1;
    return count > 1 ? `+${amount} to ${count} abilities` : `+${amount} to one ability`;
  }
  return typeof block.name === 'string' ? block.name : `Option ${i + 1}`;
}
