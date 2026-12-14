/**
 * Golden reference characters (Phase A). Every expected number is worked out by hand from the
 * rules in the comments, NOT copied from engine output. If a golden fails, suspect the engine
 * first, the arithmetic in the comment second.
 */
import type { CharacterBuild, LevelEntry } from '../types';
import type { RefId } from '../../reference/types';
import { ID, REF } from './content';

const levels = (...spec: [RefId, number][]): LevelEntry[] =>
  spec.flatMap(([classRef, n]) => Array.from({ length: n }, () => ({ classRef, hpRoll: 'average' as const })));

export interface GoldenExpectation {
  scores: Record<'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha', number>;
  proficiencyBonus: number;
  saves: Partial<Record<'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha', number>>;
  skills: Record<string, number>;
  ac: number;
  acFormula: string;
  hpMax: number;
  initiative: number;
  passivePerception: number;
  speedWalk: number;
  resources: Record<string, { max: number; recharge: string; shortRestRegain?: number }>;
  weaponMastery: number;
  armor?: string[];
  tools?: string[];
  languages?: string[];
  senses?: Record<string, number>;
  resistances?: string[];
  featuresPresent?: string[];
  featuresAbsent?: string[];
}

export interface Golden { name: string; build: CharacterBuild; expect: GoldenExpectation }

export const GOLDENS: Golden[] = [
  {
    /*
     * Dwarf Soldier Fighter 5 (Champion), 2024. Standard array STR15 DEX13 CON14 INT8 WIS12 CHA10.
     * Soldier +2 STR +1 CON → STR17(+3) CON15(+2). PB +3.
     * AC: Chain Mail 16 + Shield 2 + Defense 1 = 19.
     * HP: 10+2 (L1) + 4×(6+2) = 44, + Dwarven Toughness 5 + Tough 2×5 = 59.
     * Second Wind 3 at L4+ (2024 table), Action Surge 1, Weapon Mastery 4 at L4+.
     */
    name: 'Fighter 5 Champion — Dwarf Soldier (2024)',
    build: {
      edition: '5.5e',
      abilityBase: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
      species: REF.dwarf,
      background: REF.soldier,
      levels: levels([REF.fighter, 5]),
      decisions: {
        [ID.soldierAsi]: ['str', 'str', 'con'],
        [ID.fighterSkills]: ['Perception', 'Acrobatics'],
        [ID.fighterStyle]: [ID.feat.defense],
        [ID.fighterSubclass]: [ID.subclass.champion],
        [ID.fighterAsi4]: [ID.feat.tough],
      },
      equipment: [{ itemRef: REF.chainMail, equipped: true }, { itemRef: REF.shield, equipped: true }],
    },
    expect: {
      scores: { str: 17, dex: 13, con: 15, int: 8, wis: 12, cha: 10 },
      proficiencyBonus: 3,
      saves: { str: 6, dex: 1, con: 5, int: -1, wis: 1, cha: 0 },
      skills: { Athletics: 6, Intimidation: 3, Perception: 4, Acrobatics: 4, Stealth: 1, History: -1 },
      ac: 19, acFormula: 'Chain Mail',
      hpMax: 59,
      initiative: 1,
      passivePerception: 14,
      speedWalk: 30,
      resources: { 'second-wind': { max: 3, recharge: 'longRest', shortRestRegain: 1 }, 'action-surge': { max: 1, recharge: 'shortRest' } },
      weaponMastery: 4,
      armor: ['Light armor', 'Medium armor', 'Heavy armor', 'Shields'],
      tools: ['Gaming Set'],
      senses: { darkvision: 120 },
      resistances: ['Poison'],
      featuresPresent: ['Improved Critical', 'Remarkable Athlete', 'Extra Attack', 'Savage Attacker', 'Tough', 'Defense'],
      featuresAbsent: ['Additional Fighting Style', 'Multiclass Proficiencies'],
    },
  },
  {
    /*
     * Human Acolyte Barbarian 3 (Berserker), 2014. Array STR15 DEX14 CON13 INT8 WIS12 CHA10, Human +1 all
     * → 16/15/14/9/13/11 (mods +3 +2 +2 −1 +1 0). PB +2.
     * AC: no armor, shield → Unarmored Defense 10+2+2 = 14, +2 shield = 16.
     * HP: 12+2 + 2×(7+2) = 32. Rage 3 at L3.
     */
    name: 'Barbarian 3 Berserker — Human Acolyte (2014)',
    build: {
      edition: '5e',
      abilityBase: { str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 },
      species: REF.human2014,
      background: REF.acolyte2014,
      levels: levels([REF.barbarian, 3]),
      decisions: {
        [ID.acolyteLanguages]: ['Elvish', 'Dwarvish'],
        [ID.barbarianSkills]: ['Athletics', 'Perception'],
        [ID.barbarianSubclass]: [ID.subclass.berserker],
      },
      equipment: [{ itemRef: REF.shield, equipped: true }],
    },
    expect: {
      scores: { str: 16, dex: 15, con: 14, int: 9, wis: 13, cha: 11 },
      proficiencyBonus: 2,
      saves: { str: 5, dex: 2, con: 4, int: -1, wis: 1, cha: 0 },
      skills: { Athletics: 5, Perception: 3, Insight: 3, Religion: 1, Stealth: 2 },
      ac: 16, acFormula: 'Unarmored Defense',
      hpMax: 32,
      initiative: 2,
      passivePerception: 13,
      speedWalk: 30,
      resources: { rage: { max: 3, recharge: 'longRest' } },
      weaponMastery: 0,
      languages: ['Common', 'Elvish', 'Dwarvish'],
      featuresPresent: ['Frenzy', 'Rage', 'Unarmored Defense'],
    },
  },
  {
    /*
     * Human Criminal Monk 2, 2024. Array STR8 DEX15 CON13 INT10 WIS14 CHA12; Criminal +2 DEX +1 CON
     * → DEX17(+3) CON14(+2) WIS14(+2). PB +2.
     * AC: Unarmored Defense 10+3+2 = 15. Speed 30 + Unarmored Movement 10 = 40.
     * HP: 8+2 + (5+2) = 17. Focus 2. Initiative: DEX 3 + Alert (PB) 2 = 5.
     */
    name: 'Monk 2 — Human Criminal (2024)',
    build: {
      edition: '5.5e',
      abilityBase: { str: 8, dex: 15, con: 13, int: 10, wis: 14, cha: 12 },
      species: REF.human,
      background: REF.criminal,
      levels: levels([REF.monk, 2]),
      decisions: {
        [ID.criminalAsi]: ['dex', 'dex', 'con'],
        [ID.humanSkill]: ['Perception'],
        [ID.humanFeat]: [ID.feat.savageAttacker],
        [ID.monkSkills]: ['Acrobatics', 'Insight'],
      },
      equipment: [],
    },
    expect: {
      scores: { str: 8, dex: 17, con: 14, int: 10, wis: 14, cha: 12 },
      proficiencyBonus: 2,
      saves: { str: 1, dex: 5, con: 2, int: 0, wis: 2, cha: 1 },
      skills: { Stealth: 5, 'Sleight of Hand': 5, Acrobatics: 5, Insight: 4, Perception: 4, Athletics: -1 },
      ac: 15, acFormula: 'Unarmored Defense',
      hpMax: 17,
      initiative: 5,
      passivePerception: 14,
      speedWalk: 40,
      resources: { focus: { max: 2, recharge: 'shortRest' } },
      weaponMastery: 0,
      tools: ["Thieves' Tools"],
      featuresPresent: ['Alert', 'Savage Attacker', "Monk's Focus", 'Unarmored Movement'],
    },
  },
  {
    /*
     * Human Criminal Rogue 1 / Bard 2, 2024 (multiclass, Rogue first). Array STR8 DEX15 CON13 INT10
     * WIS12 CHA14; Criminal +2 DEX +1 CON → mods −1 +3 +2 0 +1 +2. Character level 3 → PB +2, half = 1.
     * Rogue gives DEX/INT saves; Bard (multiclass) gives NO saves, light armor, 1 skill, 1 instrument.
     * Expertise: Rogue → Stealth, Deception; Bard → Persuasion, Perception.
     * Jack of All Trades: +1 to non-proficient skills and to initiative — but Alert's +PB beats it: 3+2 = 5.
     * HP: Rogue 8+2 = 10, Bard 2×(5+2) = 14 → 24. AC: Leather 11+3 = 14. Bardic Inspiration = CHA mod 2.
     */
    name: 'Rogue 1 / Bard 2 — Human Criminal (2024 multiclass)',
    build: {
      edition: '5.5e',
      abilityBase: { str: 8, dex: 15, con: 13, int: 10, wis: 12, cha: 14 },
      species: REF.human,
      background: REF.criminal,
      levels: levels([REF.rogue, 1], [REF.bard, 2]),
      decisions: {
        [ID.criminalAsi]: ['dex', 'dex', 'con'],
        [ID.humanSkill]: ['Perception'],
        [ID.humanFeat]: [ID.feat.savageAttacker],
        [ID.rogueSkills]: ['Acrobatics', 'Deception', 'Insight', 'Investigation'],
        [ID.rogueExpertise]: ['Stealth', 'Deception'],
        [ID.bardMcSkill]: ['Persuasion'],
        [ID.bardMcInstrument]: ['Lute'],
        [ID.bardExpertise]: ['Persuasion', 'Perception'],
      },
      equipment: [{ itemRef: REF.leather, equipped: true }],
    },
    expect: {
      scores: { str: 8, dex: 17, con: 14, int: 10, wis: 12, cha: 14 },
      proficiencyBonus: 2,
      saves: { str: -1, dex: 5, con: 2, int: 2, wis: 1, cha: 2 },
      skills: {
        'Acrobatics': 5, 'Animal Handling': 2, 'Arcana': 1, 'Athletics': 0, 'Deception': 6, 'History': 1,
        'Insight': 3, 'Intimidation': 3, 'Investigation': 2, 'Medicine': 2, 'Nature': 1, 'Perception': 5,
        'Performance': 3, 'Persuasion': 6, 'Religion': 1, 'Sleight of Hand': 5, 'Stealth': 7, 'Survival': 2,
      },
      ac: 14, acFormula: 'Leather Armor',
      hpMax: 24,
      initiative: 5,
      passivePerception: 15,
      speedWalk: 30,
      resources: { 'bardic-inspiration': { max: 2, recharge: 'longRest' } },
      weaponMastery: 0,
      armor: ['Light armor'],
      tools: ["Thieves' Tools", 'Lute'],
      featuresPresent: ['Jack of All Trades', 'Sneak Attack', 'Multiclass Proficiencies'],
      featuresAbsent: ['Font of Inspiration'],
    },
  },
];
