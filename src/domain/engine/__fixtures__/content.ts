/**
 * Hand-authored content for engine tests. Mirrors the real rules for everything it models
 * (2024 PHB = XPHB, 2014 PHB = PHB); features the engine doesn't compute yet are present as
 * description-only features so gating is still tested. When the content compiler lands
 * (Phase C/D), the golden builds run against compiled content too.
 */
import type { RefId } from '../../reference/types';
import { createInMemoryContent, type ArmorStats, type InMemoryContentInput } from '../content';
import type { Ability, ChoiceOption, ClassDef, Effect, Feature, OriginKind, ScalingValue } from '../types';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
export const fid = (kind: OriginKind, ref: RefId, name: string): string => `${kind}:${ref.name}|${ref.source}:${slug(name)}`.toLowerCase();

const r = (name: string, source: string): RefId => ({ name, source });
export const REF = {
  fighter: r('Fighter', 'XPHB'), barbarian: r('Barbarian', 'PHB'), monk: r('Monk', 'XPHB'),
  rogue: r('Rogue', 'XPHB'), bard: r('Bard', 'XPHB'),
  champion: r('Champion', 'XPHB'), berserker: r('Path of the Berserker', 'PHB'),
  dwarf: r('Dwarf', 'XPHB'), human: r('Human', 'XPHB'), human2014: r('Human', 'PHB'),
  soldier: r('Soldier', 'XPHB'), criminal: r('Criminal', 'XPHB'), acolyte2014: r('Acolyte', 'PHB'),
  savageAttacker: r('Savage Attacker', 'XPHB'), alert: r('Alert', 'XPHB'), tough: r('Tough', 'XPHB'),
  asiFeat: r('Ability Score Improvement', 'XPHB'), defense: r('Defense', 'XPHB'), archery: r('Archery', 'XPHB'),
  chainMail: r('Chain Mail', 'XPHB'), leather: r('Leather Armor', 'XPHB'), shield: r('Shield', 'XPHB'),
};

// ── tiny builders ────────────────────────────────────────────────────────────

let features: Feature[] = [];
function feature(kind: OriginKind, ref: RefId, name: string, f: Partial<Feature> = {}, classRef?: RefId): Feature {
  const out: Feature = {
    id: fid(kind, ref, name),
    name,
    origin: { kind, ref, ...(classRef ? { classRef } : {}) },
    effects: [],
    choices: [],
    ...f,
  };
  features.push(out);
  return out;
}

const prof = (category: Extract<Effect, { kind: 'proficiency' }>['category'], ...values: string[]): Effect[] =>
  values.map(value => ({ kind: 'proficiency', category, value }));
const add = (ability: Ability, value: number): Effect => ({ kind: 'abilityScore', ability, op: 'add', value });
const plusOne = (...abilities: Ability[]): ChoiceOption[] =>
  abilities.map(a => ({ id: a, label: a.toUpperCase(), effects: [add(a, 1)] }));
const byLevel = (table: number[], scope: 'class' | 'character' = 'class'): ScalingValue => ({ kind: 'byLevel', scope, table });
const listOptions = (category: 'tool' | 'language', values: string[]): ChoiceOption[] =>
  values.map(v => ({ id: v, label: v, effects: prof(category, v) }));

/** 2024 background: +2/+1 or +1/+1/+1 among three abilities, two skills, a tool, an origin feat. */
function background2024(ref: RefId, abilities: Ability[], skills: string[], tool: string, feat: string): void {
  feature('background', ref, 'Ability Scores', {
    choices: [{ id: 'asi', prompt: 'Increase ability scores (+2/+1 or +1/+1/+1)', count: 3, options: plusOne(...abilities), allowDuplicates: true, maxPerOption: 2 }],
  });
  feature('background', ref, 'Proficiencies', { effects: [...prof('skill', ...skills), ...prof('tool', tool)] });
  feature('background', ref, 'Feat', { grants: [feat] });
}

export function buildFixtureContent() {
  return createInMemoryContent(fixtureInput());
}

/** The raw fixture content (so tests can mix fixture classes with compiled species/backgrounds/feats). */
export function fixtureInput(): InMemoryContentInput {
  features = [];

  // ── Feats ──────────────────────────────────────────────────────────────────
  const savage = feature('feat', REF.savageAttacker, 'Savage Attacker');
  const alert = feature('feat', REF.alert, 'Alert', { effects: [{ kind: 'proficiency', category: 'initiative', value: 'initiative' }] });
  const tough = feature('feat', REF.tough, 'Tough', { effects: [{ kind: 'modifier', target: 'hpMax', value: { kind: 'perLevel', scope: 'character', amount: 2 } }] });
  const asiFeat = feature('feat', REF.asiFeat, 'Ability Score Improvement', {
    choices: [{ id: 'asi', prompt: 'Increase one score by 2, or two scores by 1', count: 2, options: plusOne('str', 'dex', 'con', 'int', 'wis', 'cha'), allowDuplicates: true, maxPerOption: 2 }],
  });
  const defense = feature('feat', REF.defense, 'Defense', { effects: [{ kind: 'modifier', target: 'ac', value: 1, conditions: ['wearingArmor'] }] });
  const archery = feature('feat', REF.archery, 'Archery');
  const featCategories: Record<string, string[]> = {
    [savage.id]: ['Origin'], [alert.id]: ['Origin'], [tough.id]: ['Origin'],
    [asiFeat.id]: ['General'], [defense.id]: ['Fighting Style'], [archery.id]: ['Fighting Style'],
  };

  // ── Species ────────────────────────────────────────────────────────────────
  feature('species', REF.dwarf, 'Dwarf Traits', {
    effects: [
      { kind: 'speed', mode: 'walk', value: 30 },
      { kind: 'sense', sense: 'darkvision', range: 120 },
      { kind: 'defense', type: 'resistance', value: 'Poison' },
    ],
  });
  feature('species', REF.dwarf, 'Dwarven Toughness', { effects: [{ kind: 'modifier', target: 'hpMax', value: { kind: 'perLevel', scope: 'character', amount: 1 } }] });

  feature('species', REF.human, 'Human Traits', { effects: [{ kind: 'speed', mode: 'walk', value: 30 }] });
  feature('species', REF.human, 'Skillful', { choices: [{ id: 'skill', prompt: 'Gain proficiency in one skill', count: 1, options: { query: 'skill' } }] });
  feature('species', REF.human, 'Versatile', { choices: [{ id: 'feat', prompt: 'Gain an Origin feat', count: 1, options: { query: 'feat', categories: ['Origin'] } }] });

  feature('species', REF.human2014, 'Human Traits', {
    effects: [add('str', 1), add('dex', 1), add('con', 1), add('int', 1), add('wis', 1), add('cha', 1), { kind: 'speed', mode: 'walk', value: 30 }, ...prof('language', 'Common')],
  });

  // ── Backgrounds ────────────────────────────────────────────────────────────
  background2024(REF.soldier, ['str', 'dex', 'con'], ['Athletics', 'Intimidation'], 'Gaming Set', savage.id);
  background2024(REF.criminal, ['dex', 'con', 'int'], ['Sleight of Hand', 'Stealth'], "Thieves' Tools", alert.id);
  feature('background', REF.acolyte2014, 'Proficiencies', {
    effects: prof('skill', 'Insight', 'Religion'),
    choices: [{ id: 'languages', prompt: 'Two languages', count: 2, options: listOptions('language', ['Dwarvish', 'Elvish', 'Giant', 'Gnomish']) }],
  });

  // ── Fighter (2024) ─────────────────────────────────────────────────────────
  const F = REF.fighter;
  feature('class', F, 'Proficiencies', {
    level: 1, when: 'startingClass',
    effects: [...prof('save', 'str', 'con'), ...prof('armor', 'Light armor', 'Medium armor', 'Heavy armor', 'Shields'), ...prof('weapon', 'Simple weapons', 'Martial weapons')],
    choices: [{ id: 'skills', prompt: 'Choose 2 skills', count: 2, options: { query: 'skill', from: ['Acrobatics', 'Animal Handling', 'Athletics', 'History', 'Insight', 'Intimidation', 'Perception', 'Persuasion', 'Survival'] } }],
  });
  feature('class', F, 'Multiclass Proficiencies', {
    level: 1, when: 'multiclass',
    effects: [...prof('armor', 'Light armor', 'Medium armor', 'Shields'), ...prof('weapon', 'Martial weapons')],
  });
  feature('class', F, 'Fighting Style', { level: 1, choices: [{ id: 'style', prompt: 'Choose a Fighting Style feat', count: 1, options: { query: 'feat', categories: ['Fighting Style'] } }] });
  feature('class', F, 'Second Wind', {
    level: 1,
    effects: [{ kind: 'resource', id: 'second-wind', label: 'Second Wind', max: byLevel([2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]), recharge: 'longRest', shortRestRegain: 1 }],
  });
  feature('class', F, 'Weapon Mastery', { level: 1, effects: [{ kind: 'weaponMastery', count: byLevel([3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6]) }] });
  feature('class', F, 'Action Surge', { level: 2, effects: [{ kind: 'resource', id: 'action-surge', label: 'Action Surge', max: byLevel([0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2]), recharge: 'shortRest' }] });
  feature('class', F, 'Fighter Subclass', { level: 3, choices: [{ id: 'subclass', prompt: 'Choose a Fighter subclass', count: 1, options: { query: 'subclass', classRef: F } }] });
  feature('class', F, 'Ability Score Improvement 4', { level: 4, choices: [{ id: 'feat', prompt: 'Choose a feat', count: 1, options: { query: 'feat', categories: ['General', 'Origin'] } }] });
  feature('class', F, 'Extra Attack', { level: 5 });
  feature('subclass', REF.champion, 'Improved Critical', { level: 3 }, F);
  feature('subclass', REF.champion, 'Remarkable Athlete', { level: 3 }, F);
  feature('subclass', REF.champion, 'Additional Fighting Style', {
    level: 7, choices: [{ id: 'style', prompt: 'Choose another Fighting Style feat', count: 1, options: { query: 'feat', categories: ['Fighting Style'] } }],
  }, F);

  // ── Barbarian (2014) ───────────────────────────────────────────────────────
  const B = REF.barbarian;
  feature('class', B, 'Proficiencies', {
    level: 1, when: 'startingClass',
    effects: [...prof('save', 'str', 'con'), ...prof('armor', 'Light armor', 'Medium armor', 'Shields'), ...prof('weapon', 'Simple weapons', 'Martial weapons')],
    choices: [{ id: 'skills', prompt: 'Choose 2 skills', count: 2, options: { query: 'skill', from: ['Animal Handling', 'Athletics', 'Intimidation', 'Nature', 'Perception', 'Survival'] } }],
  });
  feature('class', B, 'Rage', { level: 1, effects: [{ kind: 'resource', id: 'rage', label: 'Rage', max: byLevel([2, 2, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 0]), recharge: 'longRest' }] });
  feature('class', B, 'Unarmored Defense', { level: 1, effects: [{ kind: 'acFormula', label: 'Unarmored Defense', base: 10, abilities: ['dex', 'con'], allowsShield: true }] });
  feature('class', B, 'Primal Path', { level: 3, choices: [{ id: 'subclass', prompt: 'Choose a Primal Path', count: 1, options: { query: 'subclass', classRef: B } }] });
  feature('subclass', REF.berserker, 'Frenzy', { level: 3 }, B);

  // ── Monk (2024) ────────────────────────────────────────────────────────────
  const M = REF.monk;
  feature('class', M, 'Proficiencies', {
    level: 1, when: 'startingClass',
    effects: [...prof('save', 'str', 'dex'), ...prof('weapon', 'Simple weapons', 'Martial weapons that have the Light property')],
    choices: [{ id: 'skills', prompt: 'Choose 2 skills', count: 2, options: { query: 'skill', from: ['Acrobatics', 'Athletics', 'History', 'Insight', 'Religion', 'Stealth'] } }],
  });
  feature('class', M, 'Unarmored Defense', { level: 1, effects: [{ kind: 'acFormula', label: 'Unarmored Defense', base: 10, abilities: ['dex', 'wis'], allowsShield: false }] });
  feature('class', M, 'Martial Arts', { level: 1 });
  feature('class', M, "Monk's Focus", { level: 2, effects: [{ kind: 'resource', id: 'focus', label: 'Focus Points', max: { kind: 'perLevel', amount: 1 }, recharge: 'shortRest' }] });
  feature('class', M, 'Unarmored Movement', {
    level: 2,
    effects: [{ kind: 'modifier', target: 'speed.walk', value: byLevel([0, 10, 10, 10, 10, 15, 15, 15, 15, 20, 20, 20, 20, 25, 25, 25, 25, 30, 30, 30]), conditions: ['notWearingArmor', 'noShield'] }],
  });

  // ── Rogue (2024) ───────────────────────────────────────────────────────────
  const R = REF.rogue;
  feature('class', R, 'Proficiencies', {
    level: 1, when: 'startingClass',
    effects: [...prof('save', 'dex', 'int'), ...prof('armor', 'Light armor'), ...prof('weapon', 'Simple weapons', 'Martial weapons that have the Finesse or Light property'), ...prof('tool', "Thieves' Tools")],
    choices: [{ id: 'skills', prompt: 'Choose 4 skills', count: 4, options: { query: 'skill', from: ['Acrobatics', 'Athletics', 'Deception', 'Insight', 'Intimidation', 'Investigation', 'Perception', 'Persuasion', 'Sleight of Hand', 'Stealth'] } }],
  });
  feature('class', R, 'Expertise', { level: 1, choices: [{ id: 'skills', prompt: 'Expertise in 2 of your skill proficiencies', count: 2, options: { query: 'skill', level: 'expertise' } }] });
  feature('class', R, 'Sneak Attack', { level: 1 });

  // ── Bard (2024) ────────────────────────────────────────────────────────────
  const D = REF.bard;
  feature('class', D, 'Proficiencies', {
    level: 1, when: 'startingClass',
    effects: [...prof('save', 'dex', 'cha'), ...prof('armor', 'Light armor'), ...prof('weapon', 'Simple weapons')],
    choices: [{ id: 'skills', prompt: 'Choose 3 skills', count: 3, options: { query: 'skill' } }],
  });
  feature('class', D, 'Multiclass Proficiencies', {
    level: 1, when: 'multiclass',
    effects: prof('armor', 'Light armor'),
    choices: [
      { id: 'skill', prompt: 'One skill', count: 1, options: { query: 'skill' } },
      { id: 'instrument', prompt: 'One musical instrument', count: 1, options: listOptions('tool', ['Lute', 'Flute', 'Drum']) },
    ],
  });
  feature('class', D, 'Bardic Inspiration', {
    level: 1,
    effects: [{ kind: 'resource', id: 'bardic-inspiration', label: 'Bardic Inspiration', max: { kind: 'abilityMod', ability: 'cha', min: 1 }, recharge: 'longRest' }],
  });
  feature('class', D, 'Expertise', { level: 2, choices: [{ id: 'skills', prompt: 'Expertise in 2 of your skill proficiencies', count: 2, options: { query: 'skill', level: 'expertise' } }] });
  feature('class', D, 'Jack of All Trades', {
    level: 2,
    effects: [
      { kind: 'proficiency', category: 'skill', value: '*', level: 'half' },
      { kind: 'proficiency', category: 'initiative', value: 'initiative', level: 'half' },
    ],
  });
  feature('class', D, 'Font of Inspiration', {
    level: 5,
    effects: [{ kind: 'resource', id: 'bardic-inspiration', label: 'Bardic Inspiration', max: { kind: 'abilityMod', ability: 'cha', min: 1 }, recharge: 'shortRest' }],
  });

  const classes: ClassDef[] = [
    { ref: F, hitDie: 10 }, { ref: B, hitDie: 12 }, { ref: M, hitDie: 8 }, { ref: R, hitDie: 8 }, { ref: D, hitDie: 8 },
  ];
  const armor: { ref: RefId; stats: ArmorStats }[] = [
    { ref: REF.chainMail, stats: { kind: 'heavy', ac: 16, dexCap: 0 } },
    { ref: REF.leather, stats: { kind: 'light', ac: 11 } },
    { ref: REF.shield, stats: { kind: 'shield', ac: 2 } },
  ];

  return { classes, features, armor, featCategories };
}

/** Feature ids used by the golden builds' decisions. */
export const ID = {
  soldierAsi: `${fid('background', REF.soldier, 'Ability Scores')}#asi`,
  criminalAsi: `${fid('background', REF.criminal, 'Ability Scores')}#asi`,
  acolyteLanguages: `${fid('background', REF.acolyte2014, 'Proficiencies')}#languages`,
  humanSkill: `${fid('species', REF.human, 'Skillful')}#skill`,
  humanFeat: `${fid('species', REF.human, 'Versatile')}#feat`,

  fighterSkills: `${fid('class', REF.fighter, 'Proficiencies')}#skills`,
  fighterStyle: `${fid('class', REF.fighter, 'Fighting Style')}#style`,
  fighterSubclass: `${fid('class', REF.fighter, 'Fighter Subclass')}#subclass`,
  fighterAsi4: `${fid('class', REF.fighter, 'Ability Score Improvement 4')}#feat`,

  barbarianSkills: `${fid('class', REF.barbarian, 'Proficiencies')}#skills`,
  barbarianSubclass: `${fid('class', REF.barbarian, 'Primal Path')}#subclass`,

  monkSkills: `${fid('class', REF.monk, 'Proficiencies')}#skills`,

  rogueSkills: `${fid('class', REF.rogue, 'Proficiencies')}#skills`,
  rogueExpertise: `${fid('class', REF.rogue, 'Expertise')}#skills`,
  bardMcSkill: `${fid('class', REF.bard, 'Multiclass Proficiencies')}#skill`,
  bardMcInstrument: `${fid('class', REF.bard, 'Multiclass Proficiencies')}#instrument`,
  bardExpertise: `${fid('class', REF.bard, 'Expertise')}#skills`,

  feat: {
    savageAttacker: fid('feat', REF.savageAttacker, 'Savage Attacker'),
    alert: fid('feat', REF.alert, 'Alert'),
    tough: fid('feat', REF.tough, 'Tough'),
    asi: fid('feat', REF.asiFeat, 'Ability Score Improvement'),
    defense: fid('feat', REF.defense, 'Defense'),
    archery: fid('feat', REF.archery, 'Archery'),
  },
  subclass: { champion: 'champion|xphb', berserker: 'path of the berserker|phb' },
};

/** ChoiceId of a choice inside a feature that was granted by another choice. */
export const nested = (parentChoiceId: string, featureId: string, localChoiceId: string) => `${parentChoiceId}/${featureId}#${localChoiceId}`;
