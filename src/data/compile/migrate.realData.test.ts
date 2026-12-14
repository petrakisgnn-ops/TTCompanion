/** Migration of old saved characters onto the engine, against the real compiled content. */
import { describe, expect, it } from 'vitest';
import { compileContent } from './index';
import { loadAllRaw } from './__fixtures__/rawData';
import { derive } from '../../domain/engine';
import { migrateCharacter } from '../../domain/character/migrate';
import { toEngineBuild } from '../../domain/character/record';
import type { Character } from '../../domain/character/types';

const c2024 = compileContent(loadAllRaw(), '5.5e');

function oldCharacter(over: Partial<Character>): Character {
  return {
    id: 'old-1', name: 'Old', edition: '5.5e', classes: [], race: { name: 'Human', source: 'XPHB' }, subrace: null,
    background: { name: 'Soldier', source: 'XPHB' }, alignment: null,
    personality: { trait: '', ideal: '', bond: '', flaw: '' }, appearance: { age: '', height: '', weight: '', eyes: '', skin: '', hair: '' },
    abilityScores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    hp: { max: 10, current: 10, temp: 0 }, hitDiceSpent: 0, deathSaves: { successes: 0, failures: 0 }, concentration: null, conditions: [],
    proficiencies: { skills: [], saves: [], weapons: [], armor: [], tools: [], languages: [], expertise: [] },
    knownSpells: [], preparedSpells: [], optionalFeatures: [], masteredWeapons: [], inventory: [], feats: [], resources: [],
    currency: { pp: 0, gp: 15, ep: 0, sp: 0, cp: 0 }, dashboard: { widgets: [] }, notes: 'my notes',
    ...over,
  };
}

describe('migrating an old character', () => {
  const old = oldCharacter({
    name: 'Brunhild',
    race: { name: 'Dwarf', source: 'XPHB' },
    classes: [{ classRef: { name: 'Fighter', source: 'XPHB' }, level: 5, subclass: { name: 'Champion', source: 'XPHB' } }],
    abilityScores: { str: 17, dex: 13, con: 15, int: 8, wis: 12, cha: 10 },
    hp: { max: 59, current: 40, temp: 3 },
    proficiencies: {
      skills: ['Athletics', 'Intimidation', 'Perception', 'Acrobatics'], saves: ['str', 'con'],
      weapons: ['Simple weapons', 'Martial weapons'], armor: ['Light armor'], tools: ['Dice Set'], languages: ['Common'], expertise: [],
    },
    feats: [{ name: 'Savage Attacker', source: 'XPHB' }, { name: 'Defense', source: 'XPHB' }, { name: 'Tough', source: 'XPHB' }],
    resources: [
      { id: 'second-wind', label: 'Second Wind', current: 1, max: 3, resetOn: 'longRest' },
      { id: 'action-surge', label: 'Action Surge', current: 0, max: 1, resetOn: 'shortRest' },
    ],
    inventory: [{ itemRef: { name: 'Chain Mail', source: 'XPHB' }, quantity: 1, equipped: true }, { itemRef: { name: 'Shield', source: 'XPHB' }, quantity: 1, equipped: true }],
    conditions: ['Poisoned'],
  });
  const { record, notes, pending } = migrateCharacter(old, c2024.content);
  const { sheet } = derive(toEngineBuild(record), c2024.content);

  it('infers the choices: class skills, fighting style, subclass, the level-4 feat, the gaming set', () => {
    expect(sheet.skills.Perception.level).toBe('proficient');
    expect(sheet.skills.Acrobatics.level).toBe('proficient');
    const names = sheet.features.map(f => f.name);
    expect(names).toEqual(expect.arrayContaining(['Defense', 'Improved Critical', 'Tough', 'Savage Attacker']));
    expect(names.filter(n => n === 'Savage Attacker')).toHaveLength(1); // the background's feat isn't taken twice
    expect(sheet.proficiencies.tool.map(t => t.value)).toEqual(['Dice Set']);
  });

  it('reproduces the old numbers exactly', () => {
    expect([sheet.abilities.str.value, sheet.abilities.con.value, sheet.hpMax.value, sheet.ac.value]).toEqual([17, 15, 59, 19]);
  });

  it('carries the table state over as "used" counts', () => {
    expect(record.play).toMatchObject({ hpCurrent: 40, hpTemp: 3, conditions: ['Poisoned'], resourcesUsed: { 'second-wind': 2, 'action-surge': 1 } });
    expect(record.play.currency.gp).toBe(15);
    expect(record.notes).toBe('my notes');
  });

  it('leaves what it cannot know as pending choices, explained in notes', () => {
    expect(pending.map(p => p.prompt)).toEqual(['Ability Scores: choose one option']);
    expect(notes[0]).toMatch(/Ability score increases could not be matched/);
    expect(notes.join(' ')).not.toMatch(/not placed/); // Savage Attacker comes from the background — not a leftover
    expect(record.migratedFrom).toMatchObject({ id: 'old-1', notes });
  });

  it('keeps rolled HP as a labelled adjustment', () => {
    const rolled = migrateCharacter({ ...old, hp: { max: 63, current: 63, temp: 0 } }, c2024.content);
    expect(derive(toEngineBuild(rolled.record), c2024.content).sheet.hpMax.value).toBe(63);
    expect(rolled.record.build.overrides?.[0].label).toBe('Rolled HP (migrated)');
  });

  it('multiclass: expertise and multiclass picks are placed; spell slots come back as used', () => {
    const rb = migrateCharacter(oldCharacter({
      background: { name: 'Criminal', source: 'XPHB' },
      classes: [{ classRef: { name: 'Rogue', source: 'XPHB' }, level: 1 }, { classRef: { name: 'Bard', source: 'XPHB' }, level: 2 }],
      abilityScores: { str: 8, dex: 17, con: 14, int: 10, wis: 12, cha: 14 },
      hp: { max: 24, current: 24, temp: 0 },
      proficiencies: {
        skills: ['Sleight of Hand', 'Stealth', 'Perception', 'Acrobatics', 'Deception', 'Insight', 'Investigation', 'Persuasion'],
        saves: ['dex', 'int'], weapons: [], armor: [], tools: ["Thieves' Tools", 'Lute'], languages: [],
        expertise: ['Stealth', 'Deception', 'Persuasion', 'Perception'],
      },
      feats: [{ name: 'Alert', source: 'XPHB' }, { name: 'Savage Attacker', source: 'XPHB' }],
      resources: [{ id: 'slot-1', label: '1st', current: 1, max: 3, resetOn: 'longRest' }],
    }), c2024.content);
    const s = derive(toEngineBuild(rb.record), c2024.content).sheet;
    expect(['Stealth', 'Deception', 'Persuasion', 'Perception'].map(k => s.skills[k].level)).toEqual(['expertise', 'expertise', 'expertise', 'expertise']);
    expect(s.proficiencies.tool.map(t => t.value)).toEqual(expect.arrayContaining(["Thieves' Tools", 'Lute']));
    expect(rb.record.play.slotsUsed[0]).toBe(2);
    expect(rb.notes.some(n => /Multiclass order assumed: Rogue → Bard/.test(n))).toBe(true);
  });
});
