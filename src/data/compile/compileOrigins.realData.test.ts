/**
 * The compiler against the real public/data dump: everything compiles, ids are unique and
 * resolvable, and real species/backgrounds/feats produce the same sheet as the hand-written
 * golden fixtures.
 */
import { describe, expect, it } from 'vitest';
import { compileOrigins } from './compileOrigins';
import { PATCHES } from './patches';
import { createSpellMatcher } from './spellIndex';
import { loadOriginData, loadSpellData } from './__fixtures__/rawData';
import { createInMemoryContent, derive, type CharacterBuild, type Feature } from '../../domain/engine';
import { fixtureInput, REF } from '../../domain/engine/__fixtures__/content';
import { answerAll } from '../../domain/engine/__fixtures__/answer';

const compiled = compileOrigins(loadOriginData());

/** Real origins + the hand-written fixture classes (classes are compiled in Phase D). */
function mixedContent(edition: '5e' | '5.5e' = '5.5e') {
  const fx = fixtureInput();
  const { spells, sources } = loadSpellData();
  return createInMemoryContent({
    classes: fx.classes,
    features: [...compiled.features, ...fx.features.filter(f => f.origin.kind === 'class' || f.origin.kind === 'subclass')],
    armor: fx.armor,
    featCategories: compiled.featCategories,
    spellsMatching: createSpellMatcher(spells, sources, edition),
  });
}

const base = (over: Partial<CharacterBuild>): CharacterBuild => ({
  edition: '5.5e',
  abilityBase: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
  species: { name: 'Human', source: 'XPHB' },
  background: { name: 'Soldier', source: 'XPHB' },
  levels: [{ classRef: REF.fighter, hpRoll: 'average' }],
  decisions: {},
  equipment: [],
  ...over,
});

describe('compiling the whole dump', () => {
  it('compiles every race, subrace, background and feat', () => {
    expect(compiled.report.entities).toBeGreaterThan(700);
    expect(compiled.features.length).toBeGreaterThan(compiled.report.entities);
  });

  it('feature ids are unique', () => {
    const ids = compiled.features.map(f => f.id);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect([...new Set(dupes)]).toEqual([]);
  });

  it('every grant and option points at a feature that exists', () => {
    const byId = new Set(compiled.features.map(f => f.id));
    const dangling: string[] = [];
    const check = (f: Feature, id: string) => { if (!byId.has(id)) dangling.push(`${f.id} → ${id}`); };
    for (const f of compiled.features) {
      for (const g of f.grants ?? []) check(f, g);
      for (const c of f.choices) if (Array.isArray(c.options)) for (const o of c.options) for (const g of o.features ?? []) check(f, g);
    }
    expect(dangling.join('\n')).toBe('');
  });

  it('coverage report stays small (print it to see what to patch next)', () => {
    const byDetail = new Map<string, number>();
    for (const u of compiled.report.unsupported) byDetail.set(`${u.key}: ${u.detail.replace(/".*"/, '"…"')}`, (byDetail.get(`${u.key}: ${u.detail.replace(/".*"/, '"…"')}`) ?? 0) + 1);
    console.info('[compile] unsupported:', Object.fromEntries(byDetail), '| description-only roots:', compiled.report.descriptionOnly.length, '| patched:', compiled.report.patched.length);
    expect(compiled.report.unsupported.length).toBeLessThan(40);
  });

  it('every patch targets a compiled feature (no silent typos)', () => {
    const originPatches = Object.keys(PATCHES).filter(id => /^(species|lineage|background|feat):/.test(id));
    expect(originPatches.filter(id => !compiled.report.patched.includes(id))).toEqual([]);
  });
});

describe('real species / backgrounds / feats', () => {
  const content = mixedContent();

  it('golden Fighter 5 with REAL Dwarf, Soldier, Savage Attacker, Defense and Tough matches the hand-computed sheet', () => {
    const { result } = answerAll(base({
      species: { name: 'Dwarf', source: 'XPHB' },
      levels: Array.from({ length: 5 }, () => ({ classRef: REF.fighter, hpRoll: 'average' as const })),
      equipment: [{ itemRef: REF.chainMail, equipped: true }, { itemRef: REF.shield, equipped: true }],
    }), content, [
      { match: 'soldier|xphb#ability#variant', picks: ['0'] },
      { match: '~0#asi2', picks: ['con'] },
      { match: '~0#asi', picks: ['str'] },
      { match: 'soldier|xphb#toolProficiencies#tool', picks: ['Dice Set'] },
      { match: 'fighter|xphb:proficiencies#skills', picks: ['Perception', 'Acrobatics'] },
      { match: '#style', picks: ['feat:defense|xphb'] },
      { match: '#subclass', picks: ['champion|xphb'] },
      { match: 'ability-score-improvement-4#feat', picks: ['feat:tough|xphb'] },
    ]);
    const { sheet, pending, warnings } = result;
    expect(pending.map(p => `${p.choiceId} :: ${p.prompt}`).join('\n')).toBe('');
    expect(warnings.map(w => w.message).join('\n')).toBe('');
    expect(sheet.abilities.str.value).toBe(17);
    expect(sheet.abilities.con.value).toBe(15);
    expect(sheet.hpMax.value).toBe(59);
    expect(sheet.ac.value).toBe(19);
    expect(sheet.speed.walk.value).toBe(30);
    expect(sheet.senses).toEqual({ darkvision: 120 });
    expect(sheet.defenses.resistance.map(r => r.value)).toEqual(['Poison']);
    expect(sheet.skills.Athletics.bonus).toBe(6);
    expect(sheet.proficiencies.tool.map(t => t.value)).toEqual(['Dice Set']);
    expect(sheet.features.map(f => f.name)).toEqual(expect.arrayContaining(['Savage Attacker', 'Tough', 'Defense']));
  });

  it('2024 background +2/+1 refuses the same ability twice', () => {
    const { result } = answerAll(base({}), content, [
      { match: 'soldier|xphb#ability#variant', picks: ['0'] },
      { match: '~0#asi2', picks: ['str'] },
      { match: '~0#asi', picks: ['str'] },
    ]);
    expect(result.warnings.map(w => w.code)).toContain('duplicatePick');
  });

  it('Criminal grants Alert (2024): proficiency bonus on initiative; +1/+1/+1 spread', () => {
    const { result } = answerAll(base({ background: { name: 'Criminal', source: 'XPHB' } }), content, [
      { match: 'criminal|xphb#ability#variant', picks: ['1'] },
      { match: '~1#asi3', picks: ['int'] },
      { match: '~1#asi2', picks: ['con'] },
      { match: '~1#asi', picks: ['dex'] },
    ]);
    expect(result.warnings).toEqual([]);
    expect([result.sheet.abilities.dex.value, result.sheet.abilities.con.value, result.sheet.abilities.int.value]).toEqual([14, 15, 9]);
    expect(result.sheet.initiative.sources.map(s => s.label)).toContain('Alert');
    expect(result.sheet.initiative.value).toBe(2 + 2); // DEX 14 → +2, PB +2
  });

  it('Human (2014) gets +1 to all; Variant Human replaces that with +1 to two', () => {
    const human = derive(base({ edition: '5e', species: { name: 'Human', source: 'PHB' }, background: { name: 'Acolyte', source: 'PHB' } }), mixedContent('5e'));
    expect(human.sheet.abilities.str.value).toBe(16);
    expect(human.sheet.abilities.int.value).toBe(9);

    const variant = derive(base({
      edition: '5e', species: { name: 'Human', source: 'PHB' }, lineage: { name: 'Human (Variant)', source: 'PHB' }, background: { name: 'Acolyte', source: 'PHB' },
    }), mixedContent('5e'));
    expect(variant.sheet.abilities.str.value).toBe(15);
    expect(variant.pending.map(p => p.prompt)).toEqual(expect.arrayContaining(['+1 to 2 different abilities', 'Gain a feat of your choice']));
  });

  it('Hill Dwarf (2014) stacks with Dwarf: CON +2, WIS +1, speed 25, +1 HP/level', () => {
    const r = derive(base({
      edition: '5e', species: { name: 'Dwarf', source: 'PHB' }, lineage: { name: 'Dwarf (Hill)', source: 'PHB' }, background: { name: 'Acolyte', source: 'PHB' },
    }), mixedContent('5e'));
    expect(r.sheet.abilities.con.value).toBe(16);
    expect(r.sheet.abilities.wis.value).toBe(13);
    expect(r.sheet.speed.walk.value).toBe(25);
    expect(r.sheet.hpMax.value).toBe(10 + 3 + 1);
    expect(r.sheet.proficiencies.weapon.map(w => w.value)).toEqual(expect.arrayContaining(['Battleaxe', 'Warhammer']));
  });

  it('Elf (2024) High Elf lineage: chosen ability, a Wizard cantrip from the real spell list, Detect Magic from level 3', () => {
    const answers = [
      { match: 'elf|xphb#additionalSpells#variant', picks: ['1'] },
      { match: '#spellAbility', picks: ['int'] },
      { match: '#spell', picks: ['fire bolt|xphb'] },
      { match: 'elf|xphb#skillProficiencies#skill', picks: ['Perception'] },
    ];
    const at1 = answerAll(base({ species: { name: 'Elf', source: 'XPHB' } }), content, answers).result;
    const names = (r: typeof at1) => r.sheet.spells.map(s => `${s.spell.name.toLowerCase()}:${s.ability ?? '-'}`).sort();
    expect(at1.pending.filter(p => p.origin.kind === 'species')).toEqual([]);
    expect(names(at1)).toEqual(['fire bolt:int']);

    const lvl3 = Array.from({ length: 3 }, () => ({ classRef: REF.fighter, hpRoll: 'average' as const }));
    const at3 = answerAll(base({ species: { name: 'Elf', source: 'XPHB' }, levels: lvl3 }), content, answers).result;
    expect(names(at3)).toEqual(['detect magic:int', 'fire bolt:int']);
    expect(at3.sheet.spells.find(s => s.spell.name === 'detect magic')).toMatchObject({ mode: 'innate', uses: 1, recharge: 'longRest' });
  });

  it('Magic Initiate (2024) through Human Versatile: class list → ability → 2 cantrips + 1 first-level spell', () => {
    const { result } = answerAll(base({}), content, [
      { match: 'human|xphb#feats#feat', picks: ['feat:magic initiate|xphb'] },
      { match: 'magic initiate|xphb#additionalSpells#variant', picks: ['2'] }, // Wizard Spells
      { match: '#spellAbility', picks: ['int'] },
      { match: '#spell2', picks: ['shield|xphb'] },
      { match: '#spell', picks: ['fire bolt|xphb', 'light|xphb'] },
    ]);
    expect(result.pending.filter(p => p.origin.kind === 'feat')).toEqual([]);
    const spells = result.sheet.spells.map(s => [s.spell.name.toLowerCase(), s.mode, s.ability, s.uses ?? null]);
    expect(spells).toEqual([
      ['fire bolt', 'known', 'int', null],
      ['light', 'known', 'int', null],
      ['shield', 'innate', 'int', 1],
    ]);
  });
});
