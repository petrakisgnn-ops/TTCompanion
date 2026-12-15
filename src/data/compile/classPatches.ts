/**
 * Class rules the data only has as prose or as display-only table columns — as data.
 *
 * TABLE_RESOURCES maps a class-table column label to what it means; `classFeaturePatches()`
 * adds effects to specific class features (merged through PATCHES by id).
 */
import type { ChoiceDef, ChoiceOption, Effect, Recharge, ScalingValue } from '../../domain/engine';
import type { Patch } from './patches';
import { compileExpertise, compileLanguages, compileTools } from './grants';
import { ChoiceIds, type Raw } from './piece';

export interface ColumnMeaning {
  kind: 'resource' | 'weaponMastery' | 'unarmoredMovement';
  id?: string;
  label?: string;
  recharge?: Recharge;
  /** 2024 pools: "regain one expended use on a Short Rest, all on a Long Rest". */
  shortRestRegain?: number;
}

/** Column label (with {@filter} stripped) → meaning. Keyed per edition where rules differ. */
export const TABLE_RESOURCES: Record<string, ColumnMeaning> = {
  'Rages': { kind: 'resource', id: 'rage', label: 'Rage', recharge: 'longRest' },
  'Rages@one': { kind: 'resource', id: 'rage', label: 'Rage', recharge: 'longRest', shortRestRegain: 1 },
  'Ki Points': { kind: 'resource', id: 'ki', label: 'Ki Points', recharge: 'shortRest' },
  'Focus Points': { kind: 'resource', id: 'focus', label: 'Focus Points', recharge: 'shortRest' },
  'Sorcery Points': { kind: 'resource', id: 'sorcery-points', label: 'Sorcery Points', recharge: 'longRest' },
  'Channel Divinity': { kind: 'resource', id: 'channel-divinity', label: 'Channel Divinity', recharge: 'longRest', shortRestRegain: 1 },
  'Wild Shape': { kind: 'resource', id: 'wild-shape', label: 'Wild Shape', recharge: 'longRest', shortRestRegain: 1 },
  'Second Wind': { kind: 'resource', id: 'second-wind', label: 'Second Wind', recharge: 'longRest', shortRestRegain: 1 },
  'Favored Enemy': { kind: 'resource', id: 'favored-enemy', label: "Favored Enemy (Hunter's Mark)", recharge: 'longRest' },
  'Weapon Mastery': { kind: 'weaponMastery' },
  'Unarmored Movement': { kind: 'unarmoredMovement' },
};

/** Class feature id, same scheme as compileClasses. */
export const cfId = (name: string, className: string, classSource: string, level: number, source = classSource): string =>
  `classfeature:${name}|${className}|${classSource}|${level}|${source}`.toLowerCase();

const byLevel = (table: number[]): ScalingValue => ({ kind: 'byLevel', table });
const thresholds = (steps: [number, number][]): ScalingValue =>
  byLevel(Array.from({ length: 20 }, (_, i) => steps.reduce((v, [at, n]) => (i + 1 >= at ? n : v), 0)));
const resource = (id: string, label: string, max: ScalingValue, recharge: Recharge): Effect =>
  ({ kind: 'resource', id, label, max, recharge });
const chaUses: ScalingValue = { kind: 'abilityMod', ability: 'cha', min: 1 };

/** "Expertise in N of these skills" (gaining proficiency with them too), as one choice. */
const expertiseFrom = (id: string, n: number, from: string[], prompt: string): ChoiceDef =>
  ({ id, prompt, count: n, options: { query: 'skill', from, level: 'expertise' } });
const expertiseIn = (skill: string): Effect => ({ kind: 'proficiency', category: 'skill', value: skill, level: 'expertise' });

/**
 * Grants written only in a feature's prose, expressed with the same block compilers the data's
 * structured grants use (`{ anyStandard: 2 }` languages, `{ anyProficientSkill: 1 }` expertise, …).
 * One ChoiceIds per feature keeps choice ids stable ("expertise", "language", "tool").
 */
function proseGrants(blocks: { expertise?: Raw; languages?: Raw; tools?: Raw }, extra: ChoiceDef[] = [], effects: Effect[] = []): Patch {
  const ids = new ChoiceIds();
  const pieces = [
    blocks.expertise && compileExpertise(blocks.expertise, ids),
    blocks.languages && compileLanguages(blocks.languages, ids),
    blocks.tools && compileTools(blocks.tools, ids),
  ].filter(p => !!p);
  return { effects: [...effects, ...pieces.flatMap(p => p.effects)], choices: [...extra, ...pieces.flatMap(p => p.choices)] };
}

const KNOWLEDGE_SKILLS = ['Arcana', 'History', 'Nature', 'Religion'];
const SCHOLAR_SKILLS = ['Arcana', 'History', 'Investigation', 'Medicine', 'Nature', 'Religion'];

/** Class and subclass features whose skill/expertise/language grants are only in their text. */
function expertisePatches(): Record<string, Patch> {
  const sc = (name: string, cls: string, clsSrc: string, sub: string, subSrc: string, level: number, src = subSrc) =>
    `subclassfeature:${name}|${cls}|${clsSrc}|${sub}|${subSrc}|${level}|${src}`.toLowerCase();
  return {
    // 2024 Wizard L2: Expertise in one of six knowledge skills you're proficient in.
    [cfId('Scholar', 'Wizard', 'XPHB', 2)]: { choices: [expertiseFrom('expertise', 1, SCHOLAR_SKILLS,
      "Scholar: Expertise in one of these skills you're proficient in")] },
    // 2024 Ranger L2 (and the World of Warcraft Demon Hunter's copy): 1 Expertise + 2 languages.
    [cfId('Deft Explorer', 'Ranger', 'XPHB', 2)]: proseGrants({ expertise: { anyProficientSkill: 1 }, languages: { anyStandard: 2 } }),
    [cfId('Deft Explorer', 'Demon Hunter', 'WoW', 2)]: proseGrants({ expertise: { anyProficientSkill: 1 }, languages: { anyStandard: 2 } }),
    // 2014 Ranger L1 optional (TCE) — Canny: doubled proficiency in one skill + 2 languages.
    [cfId('Deft Explorer', 'Ranger', 'PHB', 1, 'TCE')]: proseGrants({ expertise: { anyProficientSkill: 1 }, languages: { any: 2 } }),
    // Knowledge Domain: two of Arcana/History/Nature/Religion with Expertise (+2 languages 2014, +artisan's tool 2024 FRHoF).
    [sc('Blessings of Knowledge', 'Cleric', 'PHB', 'Knowledge', 'PHB', 1)]: proseGrants({ languages: { any: 2 } },
      [expertiseFrom('skills', 2, KNOWLEDGE_SKILLS, 'Blessings of Knowledge: two skills (proficiency, doubled bonus)')]),
    [sc('Blessings of Knowledge', 'Cleric', 'XPHB', 'Knowledge', 'FRHoF', 3)]: proseGrants({ tools: { anyArtisansTool: 1 } },
      [expertiseFrom('skills', 2, KNOWLEDGE_SKILLS, 'Blessings of Knowledge: two skills with Expertise')]),
    // Scout L3: proficiency + doubled bonus in Nature and Survival.
    [sc('Survivalist', 'Rogue', 'PHB', 'Scout', 'XGE', 3)]: { effects: [expertiseIn('Nature'), expertiseIn('Survival')] },
    // Purple Dragon Knight L7: Persuasion with doubled bonus.
    [sc('Royal Envoy', 'Fighter', 'PHB', 'Purple Dragon Knight (Banneret)', 'SCAG', 7)]: { effects: [expertiseIn('Persuasion')] },
  };
}

/** Subclass feature id, same scheme as compileClasses. */
export const scfId = (name: string, cls: string, clsSrc: string, sub: string, subSrc: string, level: number, src = subSrc) =>
  `subclassfeature:${name}|${cls}|${clsSrc}|${sub}|${subSrc}|${level}|${src}`.toLowerCase();

const sp = (name: string, minLevel: number): Effect => ({ kind: 'spell', spell: { name, source: 'XPHB' }, mode: 'alwaysPrepared', minLevel });
const landOption = (land: string, byLvl: Record<number, string[]>): ChoiceOption => ({
  id: land.toLowerCase(), label: land, effects: Object.entries(byLvl).flatMap(([lvl, names]) => names.map(n => sp(n, Number(lvl)))),
});
const wis1: ScalingValue = { kind: 'abilityMod', ability: 'wis', min: 1 };
/** Psi Warrior / Soulknife: 4d6 → 6d8 (5) → 8d8 (9) → 8d10 (11) → 10d10 (13) → 12d12 (17); one back on a short rest. */
const psionicDice: Effect = { kind: 'resource', id: 'psionic-energy', label: 'Psionic Energy Dice', recharge: 'longRest', shortRestRegain: 1,
  max: thresholds([[3, 4], [5, 6], [9, 8], [13, 10], [17, 12]]) };
const cha1: ScalingValue = { kind: 'abilityMod', ability: 'cha', min: 1 };

/** 2024 subclass features whose mechanics the data has only as text. */
function subclassPatches(): Record<string, Patch> {
  const X = (name: string, cls: string, sub: string, level: number) => scfId(name, cls, 'XPHB', sub, 'XPHB', level);
  return {
    // Bard
    [X('Dazzling Footwork', 'Bard', 'Dance', 3)]: { effects: [{ kind: 'acFormula', label: 'Unarmored Defense (Dance)', base: 10, abilities: ['dex', 'cha'], allowsShield: false }] },
    [X('Bonus Proficiencies', 'Bard', 'Lore', 3)]: { choices: [{ id: 'skills', prompt: 'Bonus Proficiencies: three skills', count: 3, options: { query: 'skill' } }] },
    // Cleric
    [X('Warding Flare', 'Cleric', 'Light', 3)]: { effects: [resource('warding-flare', 'Warding Flare', wis1, 'longRest')] },
    [X('War Priest', 'Cleric', 'War', 3)]: { effects: [resource('war-priest', 'War Priest', wis1, 'shortRest')] },
    // Druid
    [X('Circle of the Land Spells', 'Druid', 'Land', 3)]: { choices: [{ id: 'land', prompt: 'Circle of the Land: choose your land (change it on a long rest)', count: 1, options: [
      landOption('Arid', { 3: ['Blur', 'Burning Hands', 'Fire Bolt'], 5: ['Fireball'], 7: ['Blight'], 9: ['Wall of Stone'] }),
      landOption('Polar', { 3: ['Fog Cloud', 'Hold Person', 'Ray of Frost'], 5: ['Sleet Storm'], 7: ['Ice Storm'], 9: ['Cone of Cold'] }),
      landOption('Temperate', { 3: ['Misty Step', 'Shocking Grasp', 'Sleep'], 5: ['Lightning Bolt'], 7: ['Freedom of Movement'], 9: ['Tree Stride'] }),
      landOption('Tropical', { 3: ['Acid Splash', 'Ray of Sickness', 'Web'], 5: ['Stinking Cloud'], 7: ['Polymorph'], 9: ['Insect Plague'] }),
    ] }] },
    [X('Moonlight Step', 'Druid', 'Moon', 10)]: { effects: [resource('moonlight-step', 'Moonlight Step', wis1, 'longRest')] },
    [X('Star Map', 'Druid', 'Stars', 3)]: { effects: [resource('star-map', 'Star Map (Guiding Bolt)', wis1, 'longRest')] },
    [X('Cosmic Omen', 'Druid', 'Stars', 6)]: { effects: [resource('cosmic-omen', 'Cosmic Omen', wis1, 'longRest')] },
    // Fighter / Rogue
    [X('Combat Superiority', 'Fighter', 'Battle Master', 3)]: { effects: [resource('superiority-dice', 'Superiority Dice', thresholds([[3, 4], [7, 5], [15, 6]]), 'shortRest')] },
    [X('Student of War', 'Fighter', 'Battle Master', 3)]: { choices: [{ id: 'skill', prompt: 'Student of War: one Fighter skill', count: 1, options: { query: 'skill',
      from: ['Acrobatics', 'Animal Handling', 'Athletics', 'History', 'Insight', 'Intimidation', 'Persuasion', 'Perception', 'Survival'] } }] },
    [X('Psionic Power', 'Fighter', 'Psi Warrior', 3)]: { effects: [psionicDice] },
    [X('Psionic Power', 'Rogue', 'Soulknife', 3)]: { effects: [psionicDice] },
    // Monk
    [X('Implements of Mercy', 'Monk', 'Mercy', 3)]: { effects: [
      { kind: 'proficiency', category: 'skill', value: 'Insight' }, { kind: 'proficiency', category: 'skill', value: 'Medicine' },
      { kind: 'proficiency', category: 'tool', value: 'Herbalism Kit' }] },
    [X('Flurry of Healing and Harm', 'Monk', 'Mercy', 11)]: { effects: [resource('flurry-of-healing-and-harm', 'Flurry of Healing and Harm', wis1, 'longRest')] },
    [X('Wholeness of Body', 'Monk', 'Open Hand', 6)]: { effects: [resource('wholeness-of-body', 'Wholeness of Body', wis1, 'longRest')] },
    // Paladin / Ranger
    [X('Aura of Alacrity', 'Paladin', 'Glory', 7)]: { effects: [{ kind: 'modifier', target: 'speed.walk', value: 10 }] },
    [X('Dread Ambusher', 'Ranger', 'Gloom Stalker', 3)]: { effects: [
      { kind: 'modifier', target: 'initiative', value: { kind: 'abilityMod', ability: 'wis' } },
      resource('dreadful-strike', 'Dreadful Strike', wis1, 'longRest')] },
    [X('Umbral Sight', 'Ranger', 'Gloom Stalker', 3)]: { effects: [{ kind: 'sense', sense: 'darkvision', range: 60, orIncrease: 60 }] },
    [X('Iron Mind', 'Ranger', 'Gloom Stalker', 7)]: { effects: [{ kind: 'proficiency', category: 'save', value: 'wis' }] },
    [X('Otherworldly Glamour', 'Ranger', 'Fey Wanderer', 3)]: {
      effects: ['Deception', 'Intimidation', 'Performance', 'Persuasion'].map(s => ({ kind: 'modifier' as const, target: `skill.${s}` as const, value: wis1 })),
      choices: [{ id: 'skill', prompt: 'Otherworldly Glamour: one skill', count: 1, options: { query: 'skill', from: ['Deception', 'Performance', 'Persuasion'] } }],
    },
    // Sorcerer / Warlock / Wizard
    [X('Draconic Resilience', 'Sorcerer', 'Draconic', 3)]: { effects: [
      { kind: 'modifier', target: 'hpMax', value: { kind: 'perLevel', scope: 'class', amount: 1 } },
      { kind: 'acFormula', label: 'Draconic Resilience', base: 10, abilities: ['dex', 'cha'], allowsShield: true }] },
    [X('Restore Balance', 'Sorcerer', 'Clockwork', 3)]: { effects: [resource('restore-balance', 'Restore Balance', cha1, 'longRest')] },
    [X('Steps of the Fey', 'Warlock', 'Archfey', 3)]: { effects: [resource('steps-of-the-fey', 'Steps of the Fey', cha1, 'longRest')] },
    [X('Healing Light', 'Warlock', 'Celestial', 3)]: { effects: [resource('healing-light', 'Healing Light (d6s)',
      { kind: 'sum', parts: [{ kind: 'perLevel', scope: 'class', amount: 1 }, 1] }, 'longRest')] },
    [X("Dark One's Own Luck", 'Warlock', 'Fiend', 6)]: { effects: [resource('dark-ones-own-luck', "Dark One's Own Luck", cha1, 'longRest')] },
    [X('Portent', 'Wizard', 'Diviner', 3)]: { effects: [resource('portent', 'Portent dice', thresholds([[3, 2], [14, 3]]), 'longRest')] },
    [X('Warrior of the Gods', 'Barbarian', 'Zealot', 3)]: { effects: [resource('warrior-of-the-gods', 'Warrior of the Gods (d12s)', thresholds([[3, 4], [6, 5], [12, 6], [17, 7]]), 'longRest')] },
    [scfId('Additional Fighting Style', 'Fighter', 'XPHB', 'Champion', 'XPHB', 7)]: { choices: [{
      id: 'fightingStyle', prompt: 'Additional Fighting Style: choose another Fighting Style feat', count: 1,
      options: { query: 'feat', categories: ['Fighting Style'] },
    }] },
  };
}

export function classFeaturePatches(): Record<string, Patch> {
  const p: Record<string, Patch> = { ...expertisePatches(), ...subclassPatches() };
  const add = (id: string, ...effects: Effect[]) => { p[id] = { ...p[id], effects: [...(p[id]?.effects ?? []), ...effects] }; };
  const choose = (id: string, ...choices: ChoiceDef[]) => { p[id] = { ...p[id], choices: [...(p[id]?.choices ?? []), ...choices] }; };

  for (const src of ['PHB', 'XPHB']) {
    add(cfId('Unarmored Defense', 'Barbarian', src, 1), { kind: 'acFormula', label: 'Unarmored Defense', base: 10, abilities: ['dex', 'con'], allowsShield: true });
    add(cfId('Unarmored Defense', 'Monk', src, 1), { kind: 'acFormula', label: 'Unarmored Defense', base: 10, abilities: ['dex', 'wis'], allowsShield: false });
    add(cfId('Action Surge', 'Fighter', src, 2), resource('action-surge', 'Action Surge', thresholds([[2, 1], [17, 2]]), 'shortRest'));
    add(cfId('Indomitable', 'Fighter', src, 9), resource('indomitable', 'Indomitable', thresholds([[9, 1], [13, 2], [17, 3]]), 'longRest'));
    add(cfId('Bardic Inspiration', 'Bard', src, 1), resource('bardic-inspiration', 'Bardic Inspiration', chaUses, 'longRest'));
    add(cfId('Font of Inspiration', 'Bard', src, 5), resource('bardic-inspiration', 'Bardic Inspiration', chaUses, 'shortRest'));
    // Jack of All Trades: 2014 — any ability check (Initiative too); 2024 — only checks using a skill.
    add(cfId('Jack of All Trades', 'Bard', src, 2), { kind: 'proficiency', category: 'skill', value: '*', level: 'half' },
      ...(src === 'PHB' ? [{ kind: 'proficiency' as const, category: 'initiative' as const, value: 'initiative', level: 'half' as const }] : []));
    // Fast Movement: +10 ft while not wearing Heavy armor.
    add(cfId('Fast Movement', 'Barbarian', src, 5), { kind: 'modifier', target: 'speed.walk', value: 10, conditions: ['notWearingHeavyArmor'] });
    // Aura of Protection: you (and allies in the aura) add your Cha modifier, minimum +1, to saving throws.
    add(cfId('Aura of Protection', 'Paladin', src, 6), { kind: 'modifier', target: 'save', value: { kind: 'abilityMod', ability: 'cha', min: 1 } });
    add(cfId('Lay on Hands', 'Paladin', src, 1), resource('lay-on-hands', 'Lay on Hands', { kind: 'perLevel', amount: 5 }, 'longRest'));
    add(cfId('Arcane Recovery', 'Wizard', src, 1), resource('arcane-recovery', 'Arcane Recovery', 1, 'longRest'));
  }

  // 2024 class features the data has only as text.
  const allSaves = (['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map(a => ({ kind: 'proficiency' as const, category: 'save' as const, value: a }));
  add(cfId('Innate Sorcery', 'Sorcerer', 'XPHB', 1), resource('innate-sorcery', 'Innate Sorcery', 2, 'longRest'));
  add(cfId('Roving', 'Ranger', 'XPHB', 6), { kind: 'modifier', target: 'speed.walk', value: 10, conditions: ['notWearingHeavyArmor'] });
  add(cfId('Disciplined Survivor', 'Monk', 'XPHB', 14), ...allSaves);
  add(cfId('Diamond Soul', 'Monk', 'PHB', 14), ...allSaves);
  add(cfId('Slippery Mind', 'Rogue', 'XPHB', 15),
    { kind: 'proficiency', category: 'save', value: 'wis' }, { kind: 'proficiency', category: 'save', value: 'cha' });
  add(cfId('Slippery Mind', 'Rogue', 'PHB', 15), { kind: 'proficiency', category: 'save', value: 'wis' });
  // Thaumaturge / Magician: + Wis modifier (min +1) to two Intelligence skills.
  const wisMin1: ScalingValue = { kind: 'abilityMod', ability: 'wis', min: 1 };
  add(cfId('Thaumaturge', 'Cleric', 'XPHB', 1),
    { kind: 'modifier', target: 'skill.Arcana', value: wisMin1 }, { kind: 'modifier', target: 'skill.Religion', value: wisMin1 });
  add(cfId('Magician', 'Druid', 'XPHB', 1),
    { kind: 'modifier', target: 'skill.Arcana', value: wisMin1 }, { kind: 'modifier', target: 'skill.Nature', value: wisMin1 });
  choose(cfId('Primal Knowledge', 'Barbarian', 'XPHB', 3), { id: 'skill', prompt: 'Primal Knowledge: one more Barbarian skill', count: 1,
    options: { query: 'skill', from: ['Animal Handling', 'Athletics', 'Intimidation', 'Nature', 'Perception', 'Survival'] } });

  // 2014 pools the PHB table doesn't list.
  add(cfId('Second Wind', 'Fighter', 'PHB', 1), resource('second-wind', 'Second Wind', 1, 'shortRest'));
  add(cfId('Channel Divinity', 'Cleric', 'PHB', 2), resource('channel-divinity', 'Channel Divinity', thresholds([[2, 1], [6, 2], [18, 3]]), 'shortRest'));
  // 2014 Paladin's Channel Divinity arrives with Sacred Oath (level 3).
  add(cfId('Sacred Oath', 'Paladin', 'PHB', 3), resource('channel-divinity', 'Channel Divinity', 1, 'shortRest'));
  add(cfId('Wild Shape', 'Druid', 'PHB', 2), resource('wild-shape', 'Wild Shape', 2, 'shortRest'));

  // 2024 "choose one" options with mechanical effects (were the GRANTS table in rules/featureChoices.ts).
  add(cfId('Protector', 'Cleric', 'XPHB', 1),
    { kind: 'proficiency', category: 'weapon', value: 'Martial weapons' }, { kind: 'proficiency', category: 'armor', value: 'Heavy armor' });
  add(cfId('Warden', 'Druid', 'XPHB', 1),
    { kind: 'proficiency', category: 'weapon', value: 'Martial weapons' }, { kind: 'proficiency', category: 'armor', value: 'Medium armor' });

  // 2014 Defense fighting style is an optional feature, not a feat.
  p['optional:defense|phb'] = { effects: [{ kind: 'modifier', target: 'ac', value: 1, conditions: ['wearingArmor'] }] };
  return p;
}
