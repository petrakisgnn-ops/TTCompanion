/** The Wizard's spellbook: levelling choices, and preparing only from the book. */
import { describe, expect, it } from 'vitest';
import { compileContent } from './index';
import { loadAllRaw } from './__fixtures__/rawData';
import { derive, setDecision, type CharacterBuild } from '../../domain/engine';
import type { RefId } from '../../domain/reference/types';

const raw = loadAllRaw();
const c2024 = compileContent(raw, '5.5e');
const c2014 = compileContent(raw, '5e');
const r = (name: string, source: string): RefId => ({ name, source });
const wizard = (n: number, ref = r('Wizard', 'XPHB'), edition: '5e' | '5.5e' = '5.5e'): CharacterBuild => ({
  edition, abilityBase: { str: 8, dex: 14, con: 14, int: 16, wis: 12, cha: 10 },
  species: edition === '5e' ? r('Human', 'PHB') : r('Human', 'XPHB'), background: edition === '5e' ? r('Sage', 'PHB') : r('Sage', 'XPHB'),
  levels: Array.from({ length: n }, () => ({ classRef: ref, hpRoll: 'average' as const })), decisions: {}, equipment: [],
});
const bookChoices = (b: CharacterBuild, content = c2024.content) =>
  derive(b, content).choices.filter(c => /#spellbook\d+$/.test(c.choiceId));

describe('wizard spellbook', () => {
  it('level 1 asks for six 1st-level spells; each later level for two of a castable level', () => {
    expect(bookChoices(wizard(1)).map(c => c.count)).toEqual([6]);
    const l5 = bookChoices(wizard(5));
    expect(l5.map(c => c.count)).toEqual([6, 2, 2, 2, 2]);
    // Level 5 can add 3rd-level spells, level 2 only 1st.
    const names = (i: number) => new Set(l5[i].options.map(o => o.label));
    expect(names(4).has('Fireball')).toBe(true);
    expect(names(1).has('Fireball')).toBe(false);
    expect(names(1).has('Magic Missile')).toBe(true);
  });

  it('picks become spellbook spells, not castable known spells, and the line prepares from a book', () => {
    let b = wizard(3);
    const [first] = bookChoices(b);
    const picks = first.options.slice(0, 6).map(o => o.id);
    b = setDecision(b, first.choiceId, picks);
    const s = derive(b, c2024.content).sheet;
    expect(s.spells.filter(x => x.mode === 'spellbook')).toHaveLength(6);
    expect(s.spellcasting[0].spellbook).toBe(true);
  });

  it('a spell already written cannot be written again by a later choice', () => {
    let b = wizard(2);
    const [l1, l2] = bookChoices(b);
    const mm = l1.options.find(o => o.label === 'Magic Missile')!.id;
    b = setDecision(b, l1.choiceId, [mm]);
    const after = bookChoices(b).find(c => c.choiceId === l2.choiceId)!;
    b = setDecision(b, after.choiceId, [mm]);
    expect(derive(b, c2024.content).warnings.map(w => w.code)).toContain('duplicatePick');
  });

  it('2014 Wizard has the same spellbook; other casters do not', () => {
    expect(bookChoices(wizard(3, r('Wizard', 'PHB'), '5e'), c2014.content).map(c => c.count)).toEqual([6, 2, 2]);
    expect(bookChoices(wizard(3, r('Sorcerer', 'XPHB')))).toEqual([]);
  });
});
