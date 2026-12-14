import { describe, expect, it } from 'vitest';
import { derive } from './derive';
import { buildFixtureContent } from './__fixtures__/content';
import { GOLDENS } from './__fixtures__/goldenBuilds';

const content = buildFixtureContent();

describe.each(GOLDENS)('golden: $name', ({ build, expect: exp }) => {
  const { sheet, pending, warnings } = derive(build, content);

  it('is fully decided and clean', () => {
    expect(pending.map(p => p.choiceId)).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it('ability scores and proficiency bonus', () => {
    for (const [a, v] of Object.entries(exp.scores)) expect(sheet.abilities[a as keyof typeof exp.scores].value, a).toBe(v);
    expect(sheet.proficiencyBonus).toBe(exp.proficiencyBonus);
  });

  it('saving throws', () => {
    for (const [a, v] of Object.entries(exp.saves)) expect(sheet.saves[a as keyof typeof exp.saves].bonus, `${a} save`).toBe(v);
  });

  it('skills', () => {
    for (const [skill, v] of Object.entries(exp.skills)) expect(sheet.skills[skill].bonus, skill).toBe(v);
  });

  it('AC, HP, initiative, passive perception, speed', () => {
    expect(sheet.ac.value).toBe(exp.ac);
    expect(sheet.ac.formula).toBe(exp.acFormula);
    expect(sheet.hpMax.value).toBe(exp.hpMax);
    expect(sheet.initiative.value).toBe(exp.initiative);
    expect(sheet.passivePerception).toBe(exp.passivePerception);
    expect(sheet.speed.walk.value).toBe(exp.speedWalk);
  });

  it('resources and weapon mastery', () => {
    const got = Object.fromEntries(sheet.resources.map(r => [r.id, {
      max: r.max, recharge: r.recharge, ...(r.shortRestRegain !== undefined ? { shortRestRegain: r.shortRestRegain } : {}),
    }]));
    expect(got).toEqual(exp.resources);
    expect(sheet.weaponMasteryCount).toBe(exp.weaponMastery);
  });

  it('proficiency lists, senses, resistances', () => {
    if (exp.armor) expect(sheet.proficiencies.armor.map(p => p.value)).toEqual(exp.armor);
    if (exp.tools) expect(sheet.proficiencies.tool.map(p => p.value)).toEqual(exp.tools);
    if (exp.languages) expect(sheet.proficiencies.language.map(p => p.value)).toEqual(exp.languages);
    if (exp.senses) expect(sheet.senses).toEqual(exp.senses);
    if (exp.resistances) expect(sheet.defenses.resistance.map(r => r.value)).toEqual(exp.resistances);
  });

  it('active features', () => {
    const names = sheet.features.map(f => f.name);
    for (const n of exp.featuresPresent ?? []) expect(names, n).toContain(n);
    for (const n of exp.featuresAbsent ?? []) expect(names, n).not.toContain(n);
  });
});
