import { describe, expect, it } from 'vitest';
import { compileAbility, compileDefenses, compileFeatsGrant, compileLanguages, compileSkills, compileSkillToolLanguage, compileSpeed, compileTools, compileWeapons } from './grants';
import { compileAdditionalSpells } from './additionalSpells';
import { ChoiceIds } from './piece';
import type { ChoiceOption } from '../../domain/engine';

const ids = () => new ChoiceIds();
const optionIds = (o: unknown) => (o as ChoiceOption[]).map(x => x.id);

describe('ability', () => {
  it('fixed bonuses, with a fixed part and a choice in one block (Half-Elf)', () => {
    const p = compileAbility({ cha: 2, choose: { from: ['str', 'dex', 'con', 'int', 'wis'], count: 2 } }, ids());
    expect(p.effects).toEqual([{ kind: 'abilityScore', ability: 'cha', op: 'add', value: 2 }]);
    expect(p.choices[0]).toMatchObject({ count: 2 });
    expect(optionIds(p.choices[0].options)).toEqual(['str', 'dex', 'con', 'int', 'wis']);
  });

  it('weighted (2024 backgrounds): one choice per weight, each distinct from the others', () => {
    const p = compileAbility({ choose: { weighted: { from: ['str', 'dex', 'con'], weights: [2, 1] } } }, ids());
    expect(p.choices.map(c => [c.id, c.prompt, c.distinctFrom])).toEqual([
      ['asi', '+2 to one ability', ['asi2']],
      ['asi2', '+1 to a different ability', ['asi']],
    ]);
  });

  it('amount and max (Boons go to 30)', () => {
    const p = compileAbility({ choose: { from: ['str', 'dex'], amount: 2 }, max: 30 }, ids());
    expect((p.choices[0].options as ChoiceOption[])[0].effects).toEqual([{ kind: 'abilityScore', ability: 'str', op: 'add', value: 2, cap: 30 }]);
  });
});

describe('proficiencies', () => {
  it('skills: fixed, any, restricted choice', () => {
    const p = compileSkills({ perception: true, any: 1, choose: { from: ['animal handling', 'nature'], count: 1 } }, ids());
    expect(p.effects).toEqual([{ kind: 'proficiency', category: 'skill', value: 'Perception' }]);
    expect(p.choices.map(c => c.options)).toEqual([{ query: 'skill' }, { query: 'skill', from: ['Animal Handling', 'Nature'] }]);
  });

  it('languages: fixed + anyStandard + other', () => {
    const p = compileLanguages({ common: true, anyStandard: 1, other: true }, ids());
    expect(p.effects.map(e => (e as { value: string }).value)).toEqual(['Common']);
    expect(p.choices.map(c => c.count)).toEqual([1, 1]);
    expect(optionIds(p.choices[0].options)).toContain('Dwarvish');
    expect(optionIds(p.choices[1].options)).toContain('Draconic');
  });

  it('tools: fixed and grouped choices, apostrophes normalised', () => {
    const p = compileTools({ "thieves' tools": true, anyMusicalInstrument: 1 }, ids());
    expect(p.effects).toEqual([{ kind: 'proficiency', category: 'tool', value: "Thieves' Tools" }]);
    expect(optionIds(p.choices[0].options)).toContain('Lute');
  });

  it('skill/tool/language mix (Skilled): one choice, prefixed option ids', () => {
    const p = compileSkillToolLanguage({ choose: [{ from: ['anySkill', 'anyTool'], count: 3 }] }, ids());
    expect(p.choices).toHaveLength(1);
    expect(p.choices[0].count).toBe(3);
    const o = optionIds(p.choices[0].options);
    expect(o).toContain('skill:Stealth');
    expect(o).toContain("tool:Thieves' Tools");
  });

  it('weapons by name; weapon choice by item filter is reported, not guessed', () => {
    expect(compileWeapons({ 'longsword|phb': true }, ids()).effects).toEqual([{ kind: 'proficiency', category: 'weapon', value: 'Longsword' }]);
    const p = compileWeapons({ choose: { fromFilter: 'type=martial weapon', count: 2 } }, ids());
    expect(p.choices).toEqual([]);
    expect(p.unsupported).toHaveLength(1);
  });
});

describe('defenses, speed, feats', () => {
  it('resist: strings and choices', () => {
    const p = compileDefenses('resistance', ['poison', { choose: { from: ['fire', 'cold'] } }], ids());
    expect(p.effects).toEqual([{ kind: 'defense', type: 'resistance', value: 'Poison' }]);
    expect(optionIds(p.choices[0].options)).toEqual(['fire', 'cold']);
  });

  it('speed: number, object, `true` = walking speed', () => {
    expect(compileSpeed(30).effects).toEqual([{ kind: 'speed', mode: 'walk', value: 30 }]);
    expect(compileSpeed({ walk: 35, climb: true }).effects).toEqual([
      { kind: 'speed', mode: 'walk', value: 35 }, { kind: 'speed', mode: 'climb', value: 35 },
    ]);
  });

  it('feats: fixed grant and category choice', () => {
    const p = compileFeatsGrant({ 'alert|xphb': true, anyFromCategory: { category: ['O'], count: 1 } }, ids());
    expect(p.grants).toEqual(['feat:alert|xphb']);
    expect(compileFeatsGrant({ 'magic initiate; cleric|xphb': true }, ids()).grants).toEqual(['feat:magic initiate|xphb']);
    expect(p.choices[0].options).toEqual({ query: 'feat', categories: ['Origin'] });
  });
});

describe('additionalSpells', () => {
  it('Drow-style: ability choice, cantrip at 1, daily spells gated at 3 and 5', () => {
    const p = compileAdditionalSpells({
      ability: { choose: ['int', 'wis', 'cha'] },
      known: { 1: ['dancing lights|xphb#c'] },
      innate: { 3: { daily: { 1: ['faerie fire|xphb'] } }, 5: { daily: { 1: ['darkness|xphb'] } } },
    }, ids(), 'XPHB');
    expect(p.choices.map(c => c.id)).toEqual(['spellAbility']);
    expect(p.effects).toEqual([
      { kind: 'spell', spell: { name: 'dancing lights', source: 'XPHB' }, mode: 'known', ability: 'choice' },
      { kind: 'spell', spell: { name: 'faerie fire', source: 'XPHB' }, mode: 'innate', ability: 'choice', minLevel: 3, uses: 1, recharge: 'longRest' },
      { kind: 'spell', spell: { name: 'darkness', source: 'XPHB' }, mode: 'innate', ability: 'choice', minLevel: 5, uses: 1, recharge: 'longRest' },
    ]);
  });

  it('spell filters read like English', async () => {
    const { describeSpellFilter } = await import('./additionalSpells');
    expect(describeSpellFilter('level=0|class=Wizard', 1)).toBe('a Wizard cantrip');
    expect(describeSpellFilter('level=0|class=Cleric', 2)).toBe('2 Cleric cantrips');
    expect(describeSpellFilter('level=1|school=E;D', 1)).toBe('a 1st-level enchantment or divination spell');
  });

  it('spell choices become spell queries carrying the grant template', () => {
    const p = compileAdditionalSpells({ ability: 'int', known: { _: [{ choose: 'level=0|class=Wizard', count: 2 }] } }, ids(), 'PHB');
    expect(p.choices[0]).toMatchObject({ count: 2, options: { query: 'spell', filter: 'level=0|class=Wizard', grant: { mode: 'known', ability: 'int' } } });
  });

  it('a pick from a fixed spell list becomes static options', () => {
    const p = compileAdditionalSpells({ known: { 1: [{ choose: { from: ['hex', 'false life'] } }] } }, ids(), 'PHB');
    expect(p.choices[0].count).toBe(1);
    expect(optionIds(p.choices[0].options)).toEqual(['hex|phb', 'false life|phb']);
  });

  it('expanded lists use spell-slot gates; unknown shapes are reported', () => {
    const p = compileAdditionalSpells({ expanded: { s1: ['alarm'], s3: ['glyph of warding'] }, innate: { 1: { resource: { 1: ['x'] } } } }, ids(), 'PHB');
    expect(p.effects.map(e => (e as { minLevel?: number }).minLevel)).toEqual([undefined, 5]);
    expect(p.unsupported).toEqual(['spell usage "resource"']);
  });
});
