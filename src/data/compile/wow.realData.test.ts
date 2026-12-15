/**
 * D&D: World of Warcraft as an official 2024 book: its "pointer" classes (Mage, Priest…) are
 * shortcuts to a 2024 class, its four own classes inherit their 2024 base, and its subclasses are
 * offered where they belong.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { compileContent } from './index';
import { loadAllRaw } from './__fixtures__/rawData';
import { derive, type CharacterBuild } from '../../domain/engine';
import { classDisplay, WOW_CLASS_BASES } from '../../domain/rules/wowClasses';

type Compiled = ReturnType<typeof compileContent>;
let c: Compiled;
beforeAll(() => { c = compileContent(loadAllRaw(), '5.5e'); });

const ref = (name: string, source: string) => ({ name, source });

function build(className: string, source: string, level: number): CharacterBuild {
  return {
    edition: '5.5e', abilityBase: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
    species: ref('Human', 'XPHB'), background: ref('Soldier', 'XPHB'),
    levels: Array.from({ length: level }, () => ({ classRef: ref(className, source), hpRoll: 'average' as const })),
    decisions: {}, equipment: [],
  };
}

const subclassOptions = (className: string, source: string) => {
  const d = derive(build(className, source, 3), c.content);
  return d.pending.find(p => p.choiceId.endsWith('#subclass'))?.options ?? [];
};

describe('WoW classes', () => {
  it('lists only the four classes of its own; the others are shortcuts to 2024 classes', () => {
    const wow = c.classes.classList.filter(x => x.ref.source === 'WoW').map(x => x.ref.name).sort();
    expect(wow).toEqual(['Death Knight', 'Demon Hunter', 'Hunter', 'Shaman']);
    expect(c.classes.wowClasses.map(w => w.name).sort()).toEqual(Object.keys(WOW_CLASS_BASES).sort());
    expect(c.classes.wowClasses.find(w => w.name === 'Mage')?.base).toEqual(ref('Wizard', 'XPHB'));
    expect(c.classes.wowClasses.find(w => w.name === 'Priest')?.base).toEqual(ref('Cleric', 'XPHB'));
  });

  it("a shortcut's specializations are offered by its 2024 class", () => {
    for (const w of c.classes.wowClasses) {
      const offered = subclassOptions(w.base.name, w.base.source).map(o => o.label.replace(/ \(D&D: World of Warcraft\)$/, ''));
      expect(offered, w.name).toEqual(expect.arrayContaining(w.specializations));
    }
  });

  it('the Death Knight inherits the 2024 Paladin: d10, Charisma casting, Paladin oaths plus its own', () => {
    const d = derive(build('Death Knight', 'WoW', 6), c.content);
    expect(d.sheet.hpMax.value).toBe(10 + 5 * 6 + 6 * 1);
    expect(d.sheet.spellcasting.map(s => s.ability)).toEqual(['cha']);
    const oaths = subclassOptions('Death Knight', 'WoW').map(o => o.id);
    expect(oaths).toEqual(expect.arrayContaining(['oath of the ebon blade|wow', 'oath of devotion|xphb', 'oath of the holy|wow']));
    // Unchanged WoW copies of 2024 oaths are pointers, not second entries.
    expect(oaths).not.toContain('oath of devotion|wow');
  });

  it("the Hunter offers the Ranger's subclasses, with its own versions of Beast Master and Hunter", () => {
    const ids = subclassOptions('Hunter', 'WoW').map(o => o.id);
    expect(ids).toEqual(expect.arrayContaining(['beast master|wow', 'hunter|wow', 'gloom stalker|xphb']));
    expect(ids).not.toContain('beast master|xphb');
  });

  it("the Shaman offers the Barbarian's paths and the WoW ones", () => {
    const ids = subclassOptions('Shaman', 'WoW').map(o => o.id);
    expect(ids).toEqual(expect.arrayContaining(['path of the berserker|xphb', 'path of the elements|wow', 'path of the spiritual guardian|wow']));
  });

  it("the Evoker's Draconic Sorcery is offered by the 2024 Sorcerer, told apart by book", () => {
    const labels = subclassOptions('Sorcerer', 'XPHB').map(o => o.label);
    expect(labels).toEqual(expect.arrayContaining(['Draconic Sorcery', 'Draconic Sorcery (D&D: World of Warcraft)']));
  });
});

describe('classDisplay', () => {
  it('shows the WoW class with the D&D class it is built on', () => {
    expect(classDisplay([{ ref: ref('Wizard', 'XPHB'), level: 5 }], 'Mage')).toBe('Mage (Wizard 5)');
    expect(classDisplay([{ ref: ref('Wizard', 'XPHB'), level: 5 }], null)).toBe('Wizard 5');
  });
});
