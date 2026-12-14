/**
 * The bug classes the old "push & reconcile" model suffered from, pinned as tests:
 * changing / undoing a decision, level loss, CON re-flow, multiclass-only grants, gear swaps.
 */
import { describe, expect, it } from 'vitest';
import { derive } from './derive';
import { clearDecision, setDecision } from './decisions';
import { registerCustomEffect } from './effectHandlers';
import { buildFixtureContent, ID, nested, REF } from './__fixtures__/content';
import { GOLDENS } from './__fixtures__/goldenBuilds';
import type { CharacterBuild } from './types';

const content = buildFixtureContent();
const golden = (i: number): CharacterBuild => structuredClone(GOLDENS[i].build);
const FIGHTER = 0, BARBARIAN = 1, MONK = 2, ROGUE_BARD = 3;

describe('pending choices', () => {
  it('a fresh build lists every open choice, nothing else', () => {
    const b = { ...golden(FIGHTER), decisions: {} };
    const { pending, warnings } = derive(b, content);
    expect(pending.map(p => [p.choiceId, p.remaining])).toEqual([
      [ID.soldierAsi, 3],
      [ID.fighterSkills, 2],
      [ID.fighterStyle, 1],
      [ID.fighterSubclass, 1],
      [ID.fighterAsi4, 1],
    ]);
    expect(warnings).toEqual([]);
  });

  it('a feat picked through a choice brings its own choices (nested)', () => {
    const b = setDecision(golden(FIGHTER), ID.fighterAsi4, [ID.feat.asi]);
    const inner = nested(ID.fighterAsi4, ID.feat.asi, 'asi');
    expect(derive(b, content).pending.map(p => p.choiceId)).toEqual([inner]);

    const done = setDecision(b, inner, ['con', 'con']);
    const { sheet, pending } = derive(done, content);
    expect(pending).toEqual([]);
    expect(sheet.abilities.con.value).toBe(17);
  });

  it('subclass features wait for their class level', () => {
    const { sheet, pending } = derive(golden(FIGHTER), content);
    expect(sheet.features.map(f => f.name)).not.toContain('Additional Fighting Style');
    expect(pending).toEqual([]);

    const lvl7 = { ...golden(FIGHTER), levels: [...golden(FIGHTER).levels, ...golden(FIGHTER).levels.slice(0, 2)] };
    const r7 = derive(lvl7, content);
    expect(r7.sheet.features.map(f => f.name)).toContain('Additional Fighting Style');
    expect(r7.pending.map(p => p.prompt)).toEqual(['Choose another Fighting Style feat']); // fixture has no level-6 ASI
  });
});

describe('changing a decision needs no undo logic', () => {
  it('swapping Tough for an ASI removes exactly Tough\'s HP', () => {
    const before = derive(golden(FIGHTER), content).sheet.hpMax.value;
    const b = setDecision(golden(FIGHTER), ID.fighterAsi4, [ID.feat.asi]);
    expect(derive(b, content).sheet.hpMax.value).toBe(before - 10);
  });

  it('switching subclass drops the old subclass\'s features completely', () => {
    const b = setDecision(golden(FIGHTER), ID.fighterSubclass, []);
    const { sheet, pending } = derive(b, content);
    expect(sheet.features.map(f => f.name)).not.toContain('Improved Critical');
    expect(pending.map(p => p.choiceId)).toEqual([ID.fighterSubclass]);
  });

  it('changing a fighting style moves the AC bonus', () => {
    const b = setDecision(golden(FIGHTER), ID.fighterStyle, [ID.feat.archery]);
    expect(derive(b, content).sheet.ac.value).toBe(18);
  });

  it('clearing a skill pick removes the proficiency and re-opens the choice', () => {
    const b = setDecision(golden(FIGHTER), ID.fighterSkills, ['Acrobatics']);
    const { sheet, pending } = derive(b, content);
    expect(sheet.skills.Perception.level).toBe('none');
    expect(pending[0]).toMatchObject({ choiceId: ID.fighterSkills, remaining: 1 });
  });
});

describe('levels', () => {
  it('losing levels turns their decisions into warnings, never a crash or ghost features', () => {
    const b = { ...golden(FIGHTER), levels: golden(FIGHTER).levels.slice(0, 2) };
    const { sheet, warnings } = derive(b, content);
    expect(sheet.level).toBe(2);
    expect(sheet.features.map(f => f.name)).not.toContain('Improved Critical');
    expect(sheet.features.map(f => f.name)).not.toContain('Tough');
    expect(warnings.map(w => [w.code, w.choiceId])).toEqual([
      ['orphanDecision', ID.fighterSubclass],
      ['orphanDecision', ID.fighterAsi4],
    ]);
  });

  it('a CON increase re-flows HP across every level automatically', () => {
    const b = setDecision(setDecision(golden(FIGHTER), ID.fighterAsi4, [ID.feat.asi]),
      nested(ID.fighterAsi4, ID.feat.asi, 'asi'), ['con', 'con']); // CON 15 → 17, mod +2 → +3
    const tough = derive(golden(FIGHTER), content).sheet.hpMax.value; // 59 incl. Tough 10
    expect(derive(b, content).sheet.hpMax.value).toBe(tough - 10 + 5);
  });

  it('multiclassing INTO a class grants its multiclass proficiencies, not its saves', () => {
    const { sheet } = derive(golden(ROGUE_BARD), content);
    expect(sheet.saves.cha.level).toBe('none');
    expect(sheet.features.map(f => f.featureId)).not.toContain('class:bard|xphb:proficiencies');
  });

  it('multiclass order matters: Bard first gets Bard saves instead', () => {
    const b = golden(ROGUE_BARD);
    b.levels = [b.levels[1], b.levels[0], b.levels[2]]; // Bard, Rogue, Bard
    const { sheet } = derive(b, content);
    expect(sheet.saves.cha.level).toBe('proficient');
    expect(sheet.saves.int.level).toBe('none');
  });

  it('a resource upgrade re-declares the pool (Font of Inspiration at Bard 5)', () => {
    const b = golden(ROGUE_BARD);
    b.levels = [...b.levels, { classRef: REF.bard, hpRoll: 'average' }, { classRef: REF.bard, hpRoll: 'average' }, { classRef: REF.bard, hpRoll: 'average' }];
    const r = derive(b, content).sheet.resources.find(x => x.id === 'bardic-inspiration');
    expect(r).toMatchObject({ max: 2, recharge: 'shortRest' });
  });
});

describe('armor class rules', () => {
  it('Unarmored Defense (Barbarian) keeps working with a shield', () => {
    expect(derive(golden(BARBARIAN), content).sheet.ac).toMatchObject({ value: 16, formula: 'Unarmored Defense' });
  });

  it('Monk Unarmored Defense and Movement stop with a shield', () => {
    const b = { ...golden(MONK), equipment: [{ itemRef: REF.shield, equipped: true }] };
    const { sheet } = derive(b, content);
    expect(sheet.ac).toMatchObject({ value: 15, formula: 'Unarmored' }); // 10 + 3 + shield 2
    expect(sheet.speed.walk.value).toBe(30);
  });

  it('armor replaces unarmored formulas; Defense needs armor', () => {
    const monkInLeather = { ...golden(MONK), equipment: [{ itemRef: REF.leather, equipped: true }] };
    expect(derive(monkInLeather, content).sheet.ac.value).toBe(14);

    const fighterNoArmor = { ...golden(FIGHTER), equipment: [] };
    expect(derive(fighterNoArmor, content).sheet.ac).toMatchObject({ value: 11, formula: 'Unarmored' }); // 10 + DEX 1, no Defense
  });

  it('unequipped items are ignored', () => {
    const b = { ...golden(FIGHTER), equipment: golden(FIGHTER).equipment.map(e => ({ ...e, equipped: false })) };
    expect(derive(b, content).sheet.ac.value).toBe(11);
  });
});

describe('provenance', () => {
  it('every skill proficiency says where it came from', () => {
    const { sheet } = derive(golden(ROGUE_BARD), content);
    expect(sheet.skills.Perception.sources.map(s => s.label)).toEqual(['Skillful: Perception', 'Expertise: Perception']);
    expect(sheet.proficiencies.tool.find(t => t.value === "Thieves' Tools")!.sources).toHaveLength(2);
  });

  it('HP sources add up to the total', () => {
    const { sheet } = derive(golden(FIGHTER), content);
    expect(sheet.hpMax.sources.reduce((s, x) => s + (x.amount ?? 0), 0)).toBe(sheet.hpMax.value);
  });
});

describe('invalid decisions are reported, never silently applied', () => {
  it('unknown option, too many picks, duplicates', () => {
    let b = setDecision(golden(FIGHTER), ID.fighterSkills, ['Perception', 'Acrobatics', 'Athletics']);
    b = setDecision(b, ID.fighterStyle, ['not-a-style']);
    b = setDecision(b, ID.soldierAsi, ['str', 'str', 'str']);
    const codes = derive(b, content).warnings.map(w => w.code);
    expect(codes).toEqual(expect.arrayContaining(['tooManyPicks', 'unknownOption', 'duplicatePick']));
  });

  it('expertise in a skill the character is not proficient in', () => {
    const b = setDecision(golden(ROGUE_BARD), ID.rogueExpertise, ['Stealth', 'Arcana']);
    expect(derive(b, content).warnings.map(w => w.code)).toContain('expertiseWithoutProficiency');
  });

  it('clearDecision only removes that key', () => {
    const b = clearDecision(golden(FIGHTER), ID.fighterStyle);
    expect(Object.keys(b.decisions)).not.toContain(ID.fighterStyle);
    expect(Object.keys(b.decisions)).toHaveLength(4);
  });
});

describe('overrides and custom effects', () => {
  it('manual overrides apply with their own label', () => {
    const b = { ...golden(FIGHTER), overrides: [{ label: 'Ring of Protection', effect: { kind: 'modifier' as const, target: 'ac' as const, value: 1 } }] };
    const { sheet } = derive(b, content);
    expect(sheet.ac.value).toBe(20);
    expect(sheet.ac.sources.map(s => s.label)).toContain('Ring of Protection');
  });

  it('custom handlers plug in without touching the engine; unknown ones warn', () => {
    registerCustomEffect('test:plus-two-initiative', (_p, src, acc) => {
      acc.modifiers.push({ ...src, effect: { kind: 'modifier', target: 'initiative', value: 2 } });
    });
    const ok = { ...golden(FIGHTER), overrides: [{ label: 'Weird thing', effect: { kind: 'custom' as const, handlerId: 'test:plus-two-initiative' } }] };
    expect(derive(ok, content).sheet.initiative.value).toBe(3);

    const bad = { ...golden(FIGHTER), overrides: [{ label: 'Missing', effect: { kind: 'custom' as const, handlerId: 'nope' } }] };
    expect(derive(bad, content).warnings.map(w => w.code)).toContain('unknownCustomEffect');
  });
});

describe('purity', () => {
  it('derive never mutates the build', () => {
    const b = golden(ROGUE_BARD);
    const snapshot = structuredClone(b);
    derive(b, content);
    expect(b).toEqual(snapshot);
  });
});
