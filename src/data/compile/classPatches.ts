/**
 * Class rules the data only has as prose or as display-only table columns — as data.
 *
 * TABLE_RESOURCES maps a class-table column label to what it means; `classFeaturePatches()`
 * adds effects to specific class features (merged through PATCHES by id).
 */
import type { Effect, Recharge, ScalingValue } from '../../domain/engine';
import type { Patch } from './patches';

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

export function classFeaturePatches(): Record<string, Patch> {
  const p: Record<string, Patch> = {};
  const add = (id: string, ...effects: Effect[]) => { p[id] = { effects: [...(p[id]?.effects ?? []), ...effects] }; };

  for (const src of ['PHB', 'XPHB']) {
    add(cfId('Unarmored Defense', 'Barbarian', src, 1), { kind: 'acFormula', label: 'Unarmored Defense', base: 10, abilities: ['dex', 'con'], allowsShield: true });
    add(cfId('Unarmored Defense', 'Monk', src, 1), { kind: 'acFormula', label: 'Unarmored Defense', base: 10, abilities: ['dex', 'wis'], allowsShield: false });
    add(cfId('Action Surge', 'Fighter', src, 2), resource('action-surge', 'Action Surge', thresholds([[2, 1], [17, 2]]), 'shortRest'));
    add(cfId('Indomitable', 'Fighter', src, 9), resource('indomitable', 'Indomitable', thresholds([[9, 1], [13, 2], [17, 3]]), 'longRest'));
    add(cfId('Bardic Inspiration', 'Bard', src, 1), resource('bardic-inspiration', 'Bardic Inspiration', chaUses, 'longRest'));
    add(cfId('Font of Inspiration', 'Bard', src, 5), resource('bardic-inspiration', 'Bardic Inspiration', chaUses, 'shortRest'));
    add(cfId('Jack of All Trades', 'Bard', src, 2),
      { kind: 'proficiency', category: 'skill', value: '*', level: 'half' },
      { kind: 'proficiency', category: 'initiative', value: 'initiative', level: 'half' });
    add(cfId('Lay on Hands', 'Paladin', src, 1), resource('lay-on-hands', 'Lay on Hands', { kind: 'perLevel', amount: 5 }, 'longRest'));
    add(cfId('Arcane Recovery', 'Wizard', src, 1), resource('arcane-recovery', 'Arcane Recovery', 1, 'longRest'));
  }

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
