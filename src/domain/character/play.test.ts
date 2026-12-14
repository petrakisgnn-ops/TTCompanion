import { describe, expect, it } from 'vitest';
import { derive, setDecision, type DerivedSheet } from '../engine';
import { buildFixtureContent, ID } from '../engine/__fixtures__/content';
import { GOLDENS } from '../engine/__fixtures__/goldenBuilds';
import { emptyPlayState, type PlayState } from './record';
import {
  effectiveMaxHp, gainTempHp, heal, longRest, recordDeathSave, restoreResource, shortRest, spendHitDie, spendResource,
  takeDamage, viewPlay,
} from './play';

const content = buildFixtureContent();
const fighter = (): DerivedSheet => derive(GOLDENS[0].build, content).sheet; // Fighter 5: HP 59, Second Wind 3 (LR, +1 on SR), Action Surge 1 (SR)
const full = (sheet: DerivedSheet): PlayState => emptyPlayState(sheet.hpMax.value);

describe('hit points', () => {
  it('damage burns temp HP first', () => {
    const s = fighter();
    const p = takeDamage(gainTempHp(full(s), 5), s, 8);
    expect([p.hpTemp, p.hpCurrent]).toEqual([0, 56]);
  });

  it('temp HP do not stack (higher wins)', () => {
    expect(gainTempHp(gainTempHp(full(fighter()), 5), 3).hpTemp).toBe(5);
  });

  it('heal caps at max; healing from 0 clears death saves', () => {
    const s = fighter();
    let p = takeDamage(full(s), s, 100);
    p = recordDeathSave(p, false);
    expect(p.hpCurrent).toBe(0);
    p = heal(p, s, 10);
    expect([p.hpCurrent, p.deathSaves.failures]).toEqual([10, 0]);
    expect(heal(p, s, 999).hpCurrent).toBe(59);
  });

  it('damage at 0 HP is a death-save failure, two on a critical', () => {
    const s = fighter();
    const down = takeDamage(full(s), s, 100);
    expect(takeDamage(down, s, 1).deathSaves.failures).toBe(1);
    expect(takeDamage(down, s, 1, true).deathSaves.failures).toBe(2);
  });

  it('a lower maximum (lost a level, swapped Tough) clamps what the UI shows — no stored value to fix', () => {
    const before = fighter();
    const p = full(before);
    const after = derive(setDecision(GOLDENS[0].build, ID.fighterAsi4, [ID.feat.asi]), content).sheet; // −10 HP
    expect(viewPlay(p, after).hpCurrent).toBe(49);
    expect(effectiveMaxHp({ ...p, maxHpModifier: 5 }, after)).toBe(54);
  });

  it('spending a Hit Die heals and is limited by level', () => {
    const s = fighter();
    let p = takeDamage(full(s), s, 30);
    p = spendHitDie(p, s, 8);
    expect([p.hpCurrent, p.hitDiceSpent]).toEqual([37, 1]);
    for (let i = 0; i < 10; i++) p = spendHitDie(p, s, 1);
    expect(p.hitDiceSpent).toBe(5);
  });
});

describe('resources and rests', () => {
  it('spend / restore stay within 0..max', () => {
    const s = fighter();
    let p = spendResource(full(s), s, 'second-wind', 10);
    expect(viewPlay(p, s).resources.find(r => r.id === 'second-wind')?.remaining).toBe(0);
    p = restoreResource(p, 'second-wind', 10);
    expect(p.resourcesUsed['second-wind']).toBe(0);
  });

  it('short rest: short-rest pools refill, 2024 "regain one" pools regain one', () => {
    const s = fighter();
    let p = spendResource(spendResource(full(s), s, 'action-surge'), s, 'second-wind', 3);
    p = shortRest(p, s);
    const v = viewPlay(p, s).resources;
    expect(v.find(r => r.id === 'action-surge')?.remaining).toBe(1);
    expect(v.find(r => r.id === 'second-wind')?.remaining).toBe(1);
  });

  it('long rest: everything back, half the Hit Dice back (min 1), death saves cleared', () => {
    const s = fighter();
    let p = takeDamage(spendResource(full(s), s, 'second-wind', 3), s, 40);
    p = { ...p, hitDiceSpent: 5, deathSaves: { successes: 1, failures: 2 }, hpTemp: 4 };
    p = longRest(p, s);
    expect([p.hpCurrent, p.hpTemp, p.hitDiceSpent, p.resourcesUsed['second-wind'] ?? 0, p.deathSaves.failures]).toEqual([59, 0, 3, 0, 0]);
  });

  it('three death-save successes stabilise', () => {
    let p = emptyPlayState(0);
    for (let i = 0; i < 3; i++) p = recordDeathSave(p, true);
    expect(p.deathSaves).toEqual({ successes: 0, failures: 0 });
  });
});
