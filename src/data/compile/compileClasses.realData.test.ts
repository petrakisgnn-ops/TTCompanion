/**
 * Phase D acceptance: characters built ENTIRELY from compiled real data (classes, subclasses,
 * species, backgrounds, feats, items, spells) match hand-computed sheets.
 */
import { describe, expect, it } from 'vitest';
import { compileContent } from './index';
import { loadAllRaw } from './__fixtures__/rawData';
import { answerAll, type Answer } from '../../domain/engine/__fixtures__/answer';
import type { CharacterBuild, Feature, LevelEntry } from '../../domain/engine';
import type { RefId } from '../../domain/reference/types';

const raw = loadAllRaw();
const c2024 = compileContent(raw, '5.5e');
const c2014 = compileContent(raw, '5e');

const r = (name: string, source: string): RefId => ({ name, source });
const lv = (...spec: [RefId, number][]): LevelEntry[] =>
  spec.flatMap(([classRef, n]) => Array.from({ length: n }, () => ({ classRef, hpRoll: 'average' as const })));
const build = (over: Partial<CharacterBuild>): CharacterBuild => ({
  edition: '5.5e', abilityBase: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  species: r('Human', 'XPHB'), background: r('Soldier', 'XPHB'), levels: [], decisions: {}, equipment: [], ...over,
});
const FIGHTER = r('Fighter', 'XPHB'), BARBARIAN14 = r('Barbarian', 'PHB'), MONK = r('Monk', 'XPHB'), ROGUE = r('Rogue', 'XPHB'),
  BARD = r('Bard', 'XPHB'), WIZARD = r('Wizard', 'XPHB'), PALADIN = r('Paladin', 'XPHB'), WARLOCK = r('Warlock', 'XPHB'),
  CLERIC14 = r('Cleric', 'PHB'), WIZARD14 = r('Wizard', 'PHB'), PALADIN14 = r('Paladin', 'PHB'), SORCERER14 = r('Sorcerer', 'PHB'),
  FIGHTER14 = r('Fighter', 'PHB'), CLERIC = r('Cleric', 'XPHB');

const soldier21: Answer[] = [
  { match: 'soldier|xphb#ability#variant', picks: ['0'] },
  { match: '~0#asi2', picks: ['con'] },
  { match: '~0#asi', picks: ['str'] },
];
const criminal21 = (two: string, one: string): Answer[] => [
  { match: 'criminal|xphb#ability#variant', picks: ['0'] },
  { match: '~0#asi2', picks: [one] },
  { match: '~0#asi', picks: [two] },
];

describe('compiling every class file', () => {
  it('compiles all classes, with unique ids and no dangling references', () => {
    expect(c2024.classes.classList.length).toBeGreaterThanOrEqual(24);
    const all = [...c2024.origins.features, ...c2024.classes.features];
    const ids = new Set<string>();
    const dupes: string[] = [];
    for (const f of all) { if (ids.has(f.id)) dupes.push(f.id); ids.add(f.id); }
    expect(dupes).toEqual([]);
    const dangling: string[] = [];
    const check = (f: Feature, id: string) => { if (!ids.has(id)) dangling.push(`${f.id} → ${id}`); };
    for (const f of all) {
      for (const g of f.grants ?? []) check(f, g);
      for (const ch of f.choices) if (Array.isArray(ch.options)) for (const o of ch.options) for (const g of o.features ?? []) check(f, g);
    }
    expect(dangling.slice(0, 20).join('\n')).toBe('');
  });

  it('coverage: what the compiler could not express', () => {
    const counts = new Map<string, number>();
    for (const u of c2024.report.unsupported) counts.set(`${u.key}: ${u.detail.replace(/".*"|\{.*|missing .*/, '…')}`, (counts.get(`${u.key}: ${u.detail.replace(/".*"|\{.*|missing .*/, '…')}`) ?? 0) + 1);
    console.info('[compile classes] unsupported:', Object.fromEntries(counts));
    expect(c2024.report.unsupported.length).toBeLessThan(40);
  });

  it('every patch hits a compiled feature', async () => {
    const { PATCHES } = await import('./patches');
    expect(Object.keys(PATCHES).filter(id => !c2024.report.patched.includes(id))).toEqual([]);
  });
});

describe('golden characters, all-real data', () => {
  it('Fighter 5 Champion — Dwarf Soldier (2024): HP 59, AC 19, Second Wind 3, Action Surge 1, Mastery 4', () => {
    const { result } = answerAll(build({
      abilityBase: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
      species: r('Dwarf', 'XPHB'), levels: lv([FIGHTER, 5]),
      equipment: [{ itemRef: r('Chain Mail', 'XPHB'), equipped: true }, { itemRef: r('Shield', 'XPHB'), equipped: true }],
    }), c2024.content, [
      ...soldier21,
      { match: 'soldier|xphb#toolProficiencies#tool', picks: ['Dice Set'] },
      { match: 'fighter|xphb#proficiencies#skill', picks: ['Perception', 'Acrobatics'] },
      { match: 'fighting style|fighter|xphb|1|xphb#featProgression0', picks: ['feat:defense|xphb'] },
      { match: 'fighter subclass|fighter|xphb|3|xphb#subclass', picks: ['champion|xphb'] },
      { match: 'ability score improvement|fighter|xphb|4|xphb#feat', picks: ['feat:tough|xphb'] },
    ]);
    const { sheet, pending, warnings } = result;
    expect(pending.map(p => `${p.choiceId} :: ${p.prompt}`).join('\n')).toBe('');
    expect(warnings.map(w => w.message).join('\n')).toBe('');
    expect([sheet.hpMax.value, sheet.ac.value, sheet.abilities.str.value, sheet.abilities.con.value]).toEqual([59, 19, 17, 15]);
    expect(sheet.saves.str.bonus).toBe(6);
    expect(sheet.skills.Athletics.bonus).toBe(6);
    expect(Object.fromEntries(sheet.resources.map(x => [x.id, [x.max, x.recharge, x.shortRestRegain ?? null]]))).toEqual({
      'second-wind': [3, 'longRest', 1], 'action-surge': [1, 'shortRest', null],
      stonecunning: [3, 'longRest', null], // Dwarf: Proficiency Bonus uses
    });
    expect(sheet.weaponMasteryCount).toBe(4);
    const names = sheet.features.map(f => f.name);
    expect(names).toEqual(expect.arrayContaining(['Improved Critical', 'Remarkable Athlete', 'Extra Attack', 'Tactical Shift']));
    expect(names.filter(n => n === 'Improved Critical')).toHaveLength(1); // granted once, not via both list and header
    expect(names).not.toContain('Heroic Warrior'); // Champion level 10 — gated
    expect(sheet.spellSlots.every(n => n === 0)).toBe(true);
  });

  it('Barbarian 3 Berserker — Human Acolyte (2014): HP 32, AC 16 (Unarmored Defense + shield), Rage 3', () => {
    const { result } = answerAll(build({
      edition: '5e', abilityBase: { str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 },
      species: r('Human', 'PHB'), background: r('Acolyte', 'PHB'), levels: lv([BARBARIAN14, 3]),
      equipment: [{ itemRef: r('Shield', 'PHB'), equipped: true }],
    }), c2014.content, [
      { match: 'human|phb#languageProficiencies#language', picks: ['Halfling'] },
      { match: 'acolyte|phb#languageProficiencies#language', picks: ['Elvish', 'Dwarvish'] },
      { match: 'barbarian|phb#proficiencies#skill', picks: ['Athletics', 'Perception'] },
      { match: '|barbarian|phb|3|phb#subclass', picks: ['path of the berserker|phb'] },
    ]);
    const { sheet, pending } = result;
    expect(pending.map(p => p.prompt)).toEqual([]);
    expect([sheet.hpMax.value, sheet.ac.value, sheet.ac.formula]).toEqual([32, 16, 'Unarmored Defense']);
    expect(sheet.resources.find(x => x.id === 'rage')).toMatchObject({ max: 3, recharge: 'longRest' });
    expect(sheet.resources.find(x => x.id === 'rage')?.shortRestRegain).toBeUndefined();
    expect(sheet.features.map(f => f.name)).toContain('Frenzy');
    expect(sheet.saves.con.bonus).toBe(4);
  });

  it('Monk 2 — Human Criminal (2024): AC 15, speed 40, Focus 2, initiative 5', () => {
    const { result } = answerAll(build({
      abilityBase: { str: 8, dex: 15, con: 13, int: 10, wis: 14, cha: 12 },
      background: r('Criminal', 'XPHB'), levels: lv([MONK, 2]),
    }), c2024.content, [
      ...criminal21('dex', 'con'),
      { match: 'human|xphb#skillProficiencies#skill', picks: ['Perception'] },
      { match: 'human|xphb#feats#feat', picks: ['feat:savage attacker|xphb'] },
      { match: 'monk|xphb#proficiencies#skill', picks: ['Acrobatics', 'Insight'] },
      { match: 'monk|xphb#proficiencies#tool', picks: ['Lute'] },
    ]);
    const { sheet } = result;
    expect([sheet.ac.value, sheet.speed.walk.value, sheet.hpMax.value, sheet.initiative.value]).toEqual([15, 40, 17, 5]);
    expect(sheet.resources.find(x => x.id === 'focus')).toMatchObject({ max: 2, recharge: 'shortRest' });
  });

  it('Rogue 1 / Bard 2 — Human Criminal (2024 multiclass): skills, saves, JoAT, Expertise ×2, Bardic Inspiration', () => {
    const { result } = answerAll(build({
      abilityBase: { str: 8, dex: 15, con: 13, int: 10, wis: 12, cha: 14 },
      background: r('Criminal', 'XPHB'), levels: lv([ROGUE, 1], [BARD, 2]),
      equipment: [{ itemRef: r('Leather Armor', 'XPHB'), equipped: true }],
    }), c2024.content, [
      ...criminal21('dex', 'con'),
      { match: 'human|xphb#skillProficiencies#skill', picks: ['Perception'] },
      { match: 'human|xphb#feats#feat', picks: ['feat:savage attacker|xphb'] },
      { match: 'rogue|xphb#proficiencies#skill', picks: ['Acrobatics', 'Deception', 'Insight', 'Investigation'] },
      { match: '|rogue|xphb|1|xphb#expertise', picks: ['Stealth', 'Deception'] },
      { match: 'bard|xphb#multiclass#skill', picks: ['Persuasion'] },
      { match: 'bard|xphb#multiclass#tool', picks: ['Lute'] },
      { match: '|bard|xphb|2|xphb#expertise', picks: ['Persuasion', 'Perception'] },
    ]);
    const { sheet, pending, warnings } = result;
    expect(pending.map(p => `${p.choiceId} :: ${p.prompt}`).join('\n')).toBe('');
    expect(warnings).toEqual([]);
    expect([sheet.skills.Stealth.bonus, sheet.skills.Deception.bonus, sheet.skills.Persuasion.bonus, sheet.skills.Perception.bonus, sheet.skills.Arcana.bonus]).toEqual([7, 6, 6, 5, 1]);
    expect([sheet.saves.dex.bonus, sheet.saves.int.bonus, sheet.saves.cha.bonus]).toEqual([5, 2, 2]);
    expect([sheet.hpMax.value, sheet.ac.value, sheet.initiative.value, sheet.passivePerception]).toEqual([24, 14, 5, 15]);
    expect(sheet.resources.find(x => x.id === 'bardic-inspiration')).toMatchObject({ max: 2, recharge: 'longRest' });
    // Bard multiclass: a full caster at Bard 2 → its own table (single slot class).
    expect(sheet.spellSlots.slice(0, 2)).toEqual([3, 0]);
  });
});

describe('spellcasting', () => {
  it('Wizard 5 (2024): slots 4/3/2, 4 cantrips, 9 prepared, DC 8 + 3 + INT', () => {
    const { result } = answerAll(build({ abilityBase: { str: 8, dex: 14, con: 13, int: 16, wis: 12, cha: 10 }, background: r('Sage', 'XPHB'), levels: lv([WIZARD, 5]) }), c2024.content, []);
    const { sheet } = result;
    expect(sheet.spellSlots).toEqual([4, 3, 2, 0, 0, 0, 0, 0, 0]);
    expect(sheet.spellcasting).toHaveLength(1);
    expect(sheet.spellcasting[0]).toMatchObject({ ability: 'int', cantrips: 4, prepared: 9, saveDc: 8 + 3 + 3, attackBonus: 6 });
  });

  it('Paladin 2 / Warlock 3 (2024): Paladin slots from its own table, Pact Magic separate', () => {
    const { result } = answerAll(build({ levels: lv([PALADIN, 2], [WARLOCK, 3]) }), c2024.content, []);
    expect(result.sheet.spellSlots.slice(0, 2)).toEqual([2, 0]);
    expect(result.sheet.pactMagic).toEqual({ slots: 2, slotLevel: 2 });
  });

  it('Cleric 3 / Wizard 2 (2014): full + full = caster level 5 on the multiclass table', () => {
    const { result } = answerAll(build({ edition: '5e', species: r('Human', 'PHB'), background: r('Acolyte', 'PHB'), levels: lv([CLERIC14, 3], [WIZARD14, 2]) }), c2014.content, []);
    expect(result.sheet.spellSlots.slice(0, 4)).toEqual([4, 3, 2, 0]);
  });

  it('Paladin 3 / Sorcerer 2 (2014): half rounds down → caster level 3', () => {
    const { result } = answerAll(build({ edition: '5e', species: r('Human', 'PHB'), background: r('Acolyte', 'PHB'), levels: lv([PALADIN14, 3], [SORCERER14, 2]) }), c2014.content, []);
    expect(result.sheet.spellSlots.slice(0, 3)).toEqual([4, 2, 0]);
  });

  it('Paladin 5 alone (2014) uses its own table; prepared = level/2 + CHA (min 1)', () => {
    const { result } = answerAll(build({ edition: '5e', abilityBase: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 16 }, species: r('Human', 'PHB'), background: r('Acolyte', 'PHB'), levels: lv([PALADIN14, 5]) }), c2014.content, []);
    expect(result.sheet.spellSlots.slice(0, 3)).toEqual([4, 2, 0]);
    expect(result.sheet.spellcasting[0].prepared).toBe(2 + 3); // floor(5/2) + CHA 17 → +3 (Human +1)
  });

  it('Eldritch Knight 3 (2014): third-caster subclass gets 2 first-level slots and 2 cantrips', () => {
    const { result } = answerAll(build({ edition: '5e', species: r('Human', 'PHB'), background: r('Acolyte', 'PHB'), levels: lv([FIGHTER14, 3]) }), c2014.content, [
      { match: '|fighter|phb|3|phb#subclass', picks: ['eldritch knight|phb'] },
    ]);
    expect(result.sheet.spellSlots.slice(0, 2)).toEqual([2, 0]);
    expect(result.sheet.spellcasting[0]).toMatchObject({ ability: 'int', cantrips: 2, known: 3 });
  });
});

describe('choose-one features and option picks', () => {
  it('Divine Order: Protector grants heavy armor + martial weapons (2024 Cleric)', () => {
    const { result } = answerAll(build({ levels: lv([CLERIC, 1]) }), c2024.content, [
      { match: 'divine order|cleric|xphb|1|xphb#option', picks: ['classfeature:protector|cleric|xphb|1|xphb'] },
    ]);
    const armor = result.sheet.proficiencies.armor.map(a => a.value);
    expect(armor).toContain('Heavy armor');
    expect(result.sheet.proficiencies.weapon.map(w => w.value)).toContain('Martial weapons');
  });

  it('Battle Master 3 (2014) asks for 3 maneuvers from the real maneuver list', () => {
    const { result } = answerAll(build({ edition: '5e', species: r('Human', 'PHB'), background: r('Acolyte', 'PHB'), levels: lv([FIGHTER14, 3]) }), c2014.content, [
      { match: '|fighter|phb|3|phb#subclass', picks: ['battle master|phb'] },
    ]);
    const maneuvers = result.pending.find(p => /maneuver/i.test(p.prompt));
    expect(maneuvers?.count).toBe(3);
    expect(maneuvers!.options.length).toBeGreaterThan(10);
  });

  it('Warlock 1 (2024) picks 1 invocation; the 2014 ASI offers "Ability Score Improvement" or any 2014 feat', () => {
    const wl = answerAll(build({ levels: lv([WARLOCK, 1]) }), c2024.content, []).result;
    expect(wl.pending.find(p => /invocation/i.test(p.prompt))?.count).toBe(1);

    const f4 = answerAll(build({ edition: '5e', species: r('Human', 'PHB'), background: r('Acolyte', 'PHB'), levels: lv([FIGHTER14, 4]) }), c2014.content, [
      { match: '|fighter|phb|4|phb#feat', picks: ['asi'] },
      { match: '/asi:2014#asi', picks: ['str', 'str'] },
    ]).result;
    expect(f4.sheet.abilities.str.value).toBe(10 + 1 + 2);
  });
});

describe('sweep', () => {
  it('every class version × every subclass, levels 1–20: derives without throwing or broken references', () => {
    const problems: string[] = [];
    let builds = 0;
    for (const [compiled, edition] of [[c2024, '5.5e'], [c2014, '5e']] as const) {
      for (const { ref } of compiled.classes.classList) {
        const at20 = build({ edition, levels: lv([ref, 20]) });
        const gate = answerAll(at20, compiled.content, []).result.pending.find(p => p.choiceId.endsWith('#subclass'));
        const subclassIds = gate ? gate.options.map(o => o.id) : [''];
        for (const sub of subclassIds) {
          for (let level = 1; level <= 20; level++) {
            const b = build({ edition, levels: lv([ref, level]), decisions: gate && sub ? { [gate.choiceId]: [sub] } : {} });
            builds++;
            try {
              const { warnings } = answerAll(b, compiled.content, []).result;
              for (const w of warnings) if (w.code === 'unknownFeature' || w.code === 'unknownClass' || w.code === 'unknownCustomEffect') problems.push(`${ref.name}|${ref.source} ${sub} L${level}: ${w.message}`);
            } catch (e) {
              problems.push(`${ref.name}|${ref.source} ${sub} L${level}: threw ${(e as Error).message}`);
            }
          }
        }
      }
    }
    console.info(`[sweep] ${builds} builds`);
    expect(problems.slice(0, 15).join('\n')).toBe('');
    // Thousands of builds: about 5 s on a laptop, more under load.
  }, 30_000);
});
