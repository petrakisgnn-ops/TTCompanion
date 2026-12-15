/**
 * Mechanics the data only has as prose. Keyed by compiled ROOT feature id; merged into that
 * feature after compilation. This is where rules knowledge lives as data — add an entry, add a
 * test. The coverage report lists description-only features to pick from next.
 */
import type { ChoiceDef, Effect } from '../../domain/engine';
import { classFeaturePatches } from './classPatches';

export interface Patch {
  effects?: Effect[];
  choices?: ChoiceDef[];
  note?: string;
}

const perLevel = (amount: number): Effect =>
  ({ kind: 'modifier', target: 'hpMax', value: { kind: 'perLevel', scope: 'character', amount } });

const pbUses = (id: string, label: string, recharge: 'shortRest' | 'longRest'): Effect =>
  ({ kind: 'resource', id, label, max: { kind: 'proficiencyBonus' }, recharge });

export const PATCHES: Record<string, Patch> = {
  // ── Species (2024): limited uses and the Wood Elf's speed ──
  'species:goliath|xphb': { effects: [pbUses('giant-ancestry', 'Giant Ancestry', 'longRest')] },
  'species:orc|xphb': { effects: [pbUses('adrenaline-rush', 'Adrenaline Rush', 'shortRest'),
    { kind: 'resource', id: 'relentless-endurance', label: 'Relentless Endurance', max: 1, recharge: 'longRest' }] },
  'species:elf|xphb#additionalSpells~2': { effects: [{ kind: 'speed', mode: 'walk', value: 35 }], note: 'Wood Elf: Speed 35 ft' },
  // ── Feats (2024) ──
  'feat:alert|xphb': { effects: [{ kind: 'proficiency', category: 'initiative', value: 'initiative' }], note: 'Initiative Proficiency' },
  'feat:tough|xphb': { effects: [perLevel(2)] },
  'feat:lucky|xphb': { effects: [{ kind: 'resource', id: 'luck', label: 'Luck Points', max: { kind: 'proficiencyBonus' }, recharge: 'longRest' }] },
  'feat:speedy|xphb': { effects: [{ kind: 'modifier', target: 'speed.walk', value: 10 }] },
  'feat:defense|xphb': { effects: [{ kind: 'modifier', target: 'ac', value: 1, conditions: ['wearingArmor'] }] },

  // ── Feats (2014) ──
  'feat:alert|phb': { effects: [{ kind: 'modifier', target: 'initiative', value: 5 }] },
  'feat:tough|phb': { effects: [perLevel(2)] },
  'feat:lucky|phb': { effects: [{ kind: 'resource', id: 'luck', label: 'Luck Points', max: 3, recharge: 'longRest' }] },
  'feat:mobile|phb': { effects: [{ kind: 'modifier', target: 'speed.walk', value: 10 }] },
  'feat:observant|phb': { effects: [{ kind: 'modifier', target: 'passivePerception', value: 5 }] },

  // ── Species / lineages ──
  'species:dwarf|xphb': { effects: [perLevel(1), pbUses('stonecunning', 'Stonecunning (Tremorsense)', 'longRest')], note: 'Dwarven Toughness; Stonecunning uses' },
  'lineage:dwarf (hill)|phb': { effects: [perLevel(1)], note: 'Dwarven Toughness' },

  // ── Classes (see classPatches.ts) ──
  ...classFeaturePatches(),
};
