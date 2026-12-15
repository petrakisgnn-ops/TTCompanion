/** Magic items' bonuses (AC, saves, spell attack/DC, ability scores) reach the sheet while equipped/attuned. */
import { describe, expect, it } from 'vitest';
import { compileContent } from './index';
import { loadAllRaw } from './__fixtures__/rawData';
import { derive, type CharacterBuild, type EquippedItem } from '../../domain/engine';
import type { RefId } from '../../domain/reference/types';
import { deriveRecord } from '../../domain/character/deriveRecord';
import { newCharacterRecord } from '../../domain/character/newRecord';
import { blankCustomItem, customItemRef } from '../../domain/character/customItems';

const c2024 = compileContent(loadAllRaw(), '5.5e').content;
const r = (name: string, source: string): RefId => ({ name, source });
const WIZARD = r('Wizard', 'XPHB');
const wizard5 = (equipment: EquippedItem[]): CharacterBuild => ({
  edition: '5.5e', abilityBase: { str: 8, dex: 14, con: 14, int: 16, wis: 12, cha: 10 },
  species: r('Human', 'XPHB'), background: r('Sage', 'XPHB'),
  levels: Array.from({ length: 5 }, () => ({ classRef: WIZARD, hpRoll: 'average' as const })), decisions: {}, equipment,
});
const STAFF = r('Staff of Power', 'XDMG');

describe('magic item effects', () => {
  const plain = derive(wizard5([]), c2024).sheet;

  it('Staff of Power: +2 AC, saves and spell attack, only while equipped and attuned', () => {
    const notAttuned = derive(wizard5([{ itemRef: STAFF, equipped: true }]), c2024).sheet;
    expect(notAttuned.ac.value).toBe(plain.ac.value);

    const s = derive(wizard5([{ itemRef: STAFF, equipped: true, attuned: true }]), c2024).sheet;
    expect(s.ac.value).toBe(plain.ac.value + 2);
    expect(s.saves.int.bonus).toBe(plain.saves.int.bonus + 2);
    expect(s.saves.str.bonus).toBe(plain.saves.str.bonus + 2);
    expect(s.spellcasting[0].attackBonus).toBe(plain.spellcasting[0].attackBonus + 2);
    expect(s.spellcasting[0].saveDc).toBe(plain.spellcasting[0].saveDc);
    expect(s.spellcasting[0].attackSources?.map(x => x.label)).toEqual(['Staff of Power']);
    expect(s.saves.dex.sources.map(x => x.label)).toContain('Staff of Power');

    const unequipped = derive(wizard5([{ itemRef: STAFF, equipped: false, attuned: true }]), c2024).sheet;
    expect(unequipped.ac.value).toBe(plain.ac.value);
  });

  it('Robe of the Archmagi: base AC 15 + Dex, +2 spell save DC; Ring of Protection AC and saves', () => {
    const s = derive(wizard5([
      { itemRef: r('Robe of the Archmagi', 'XDMG'), equipped: true, attuned: true },
      { itemRef: r('Ring of Protection', 'XDMG'), equipped: true, attuned: true },
    ]), c2024).sheet;
    expect(s.spellcasting[0].saveDc).toBe(plain.spellcasting[0].saveDc + 2);
    expect(s.ac.value).toBe(15 + 2 + 1); // robe 15 + Dex +2, ring +1
    expect(s.saves.wis.bonus).toBe(plain.saves.wis.bonus + 1);
  });

  it('Belt of Hill Giant Strength sets STR to 21; Ioun Stone adds +2', () => {
    const s = derive(wizard5([
      { itemRef: r('Belt of Hill Giant Strength', 'XDMG'), equipped: true, attuned: true },
      { itemRef: r('Ioun Stone, Agility', 'XDMG'), equipped: true, attuned: true },
    ]), c2024).sheet;
    expect(s.abilities.str.value).toBe(21);
    expect(s.abilities.dex.value).toBe(plain.abilities.dex.value + 2);
  });

  it('Bracers of Defense only count without armor or shield', () => {
    const bare = derive(wizard5([{ itemRef: r('Bracers of Defense', 'XDMG'), equipped: true, attuned: true }]), c2024).sheet;
    expect(bare.ac.value).toBe(plain.ac.value + 2);
    const armored = derive(wizard5([
      { itemRef: r('Bracers of Defense', 'XDMG'), equipped: true, attuned: true },
      { itemRef: r('Leather Armor', 'XPHB'), equipped: true },
    ]), c2024).sheet;
    const leatherOnly = derive(wizard5([{ itemRef: r('Leather Armor', 'XPHB'), equipped: true }]), c2024).sheet;
    expect(armored.ac.value).toBe(leatherOnly.ac.value);
  });

  it('only three attuned items work; a fourth is ignored with a warning', () => {
    const items = ['Ring of Protection', 'Cloak of Protection', 'Bracers of Defense', 'Amulet of Health']
      .map(n => ({ itemRef: r(n, 'XDMG'), equipped: true, attuned: true }));
    const { sheet, warnings } = derive(wizard5(items), c2024);
    expect(warnings.map(w => w.code)).toContain('attunementLimit');
    expect(sheet.ac.value).toBe(plain.ac.value + 4);            // ring +1, cloak +1, bracers +2
    expect(sheet.abilities.con.value).toBe(plain.abilities.con.value); // amulet (4th) ignored
  });

  it('custom items add save and spell bonuses', () => {
    const rod = { ...blankCustomItem('rod'), name: 'Rod of the Pact Keeper +1', kind: 'other' as const, requiresAttunement: true, spellAttackBonus: 1, spellDcBonus: 1 };
    const rec = newCharacterRecord({ id: 't', name: 'T', edition: '5.5e', abilityBase: wizard5([]).abilityBase, species: r('Human', 'XPHB'),
      background: r('Sage', 'XPHB'), firstClass: WIZARD, dashboard: { widgets: [] } });
    const record = { ...rec, build: { ...wizard5([]) }, customItems: [rod], inventory: [{ itemRef: customItemRef(rod), quantity: 1, equipped: true, attuned: true }] };
    const s = deriveRecord(record, c2024).sheet;
    expect(s.spellcasting[0].saveDc).toBe(plain.spellcasting[0].saveDc + 1);
    expect(s.spellcasting[0].attackBonus).toBe(plain.spellcasting[0].attackBonus + 1);
  });
});
