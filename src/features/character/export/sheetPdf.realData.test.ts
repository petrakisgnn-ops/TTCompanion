// @vitest-environment node
/**
 * The exported character sheet, built from real characters (the web-sourced acceptance-test
 * characters, rebuilt through level-up and item assignment): the model holds the right numbers,
 * spells and items, the document has no unrendered markup, and pdfmake turns it into a real PDF.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compileContent } from '../../../data/compile';
import { loadAllRaw } from '../../../data/compile/__fixtures__/rawData';
import { viewPlay } from '../../../domain/character/play';
import { refKey, type Item, type Spell } from '../../../domain/reference/types';
import { TruthDriver, type TruthCharacter } from '../../../test/truth/truthDriver';
import { buildSheetModel, type SheetModel } from './sheetModel';
import { pdfFileName, sheetDocDefinition } from './sheetPdfDocument';

const raw = loadAllRaw();
const content = compileContent(raw, '5.5e').content;
const characters = (JSON.parse(readFileSync(join(process.cwd(), 'src/test/truth/characters.json'), 'utf8')) as { characters: TruthCharacter[] }).characters;
const spells = new Map((raw.spells as unknown as Spell[]).map(s => [refKey(s), s]));
const items = new Map((raw.items.flat() as unknown as Item[]).map(i => [refKey(i), i]));

async function modelFor(id: string, prepared: string[] = []): Promise<{ truth: TruthCharacter; model: SheetModel }> {
  const truth = characters.find(c => c.id === id)!;
  const { record: built, sheet } = await new TruthDriver(truth, content).run();
  const record = {
    ...built, name: 'Thalia Ναυσικά',
    play: { ...built.play, preparedSpells: prepared.map(name => ({ name, source: 'XPHB' })) },
  };
  return { truth, model: buildSheetModel({ record, sheet, view: viewPlay(record.play, sheet), items, spells }) };
}

describe('character sheet PDF', () => {
  let cleric: { truth: TruthCharacter; model: SheetModel };
  let warlock: { truth: TruthCharacter; model: SheetModel };
  beforeAll(async () => {
    cleric = await modelFor('cleric-light-domain', ['Bless', 'Cure Wounds', 'Spiritual Weapon']);
    warlock = await modelFor('warlock-fiend-patron');
  });

  it('carries the derived numbers', () => {
    const { truth, model } = cleric;
    expect(model.subtitle).toContain('Cleric 7');
    expect(model.combat.ac).toBe(truth.expected.ac);
    expect(model.combat.hp.max).toBe(truth.expected.hpMax);
    expect(model.combat.initiative).toBe(truth.expected.initiative);
    expect(Object.fromEntries(model.abilities.map(a => [a.ability, a.score]))).toEqual(truth.expected.abilities);
    expect(model.skills).toHaveLength(18);
    expect(model.attacks.map(a => a.name)).toContain('Dagger');
  });

  it('lists every spell with its details and how the character has it', () => {
    const sc = cleric.model.spellcasting!;
    expect(sc.lines[0]).toMatchObject({ className: 'Cleric', ability: 'WIS', saveDc: cleric.truth.expected.spellcasting!.dc });
    const bless = sc.spells.find(s => s.name === 'Bless')!;
    expect(bless).toMatchObject({ level: 1, concentration: true, status: ['prepared'] });
    expect(bless.duration).toBe('Concentration, up to 1 minute');
    // Light Domain spells are always prepared, credited to the subclass.
    const burning = sc.spells.find(s => s.name === 'Burning Hands')!;
    expect(burning.status.join()).toMatch(/always prepared/);
    // Sorted by level, then name.
    const levels = sc.spells.map(s => s.level ?? 99);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(sc.spells.every(s => s.level !== null)).toBe(true);
  });

  it('shows Pact Magic for a Warlock', () => {
    const pact = warlock.truth.expected.spellcasting!.pact!;
    expect(warlock.model.spellcasting?.pact).toMatchObject({ slotLevel: pact.level, slots: pact.slots });
  });

  it('lists inventory with attunement', () => {
    const inv = cleric.model.inventory;
    expect(inv.items.map(i => i.name)).toEqual(expect.arrayContaining(['Hide Armor', 'Shield', 'Dagger']));
    expect(inv.attuned).toBeLessThanOrEqual(inv.attunementLimit);
    expect(inv.items.filter(i => i.attuned)).toHaveLength(inv.attuned);
  });

  it('includes feature text as plain text, grouped by origin', () => {
    const groups = cleric.model.features.map(g => g.title);
    expect(groups).toEqual(expect.arrayContaining(['Species', 'Background', 'Class', 'Subclass']));
    const text = JSON.stringify(cleric.model.features);
    expect(text).not.toContain('{@');
    expect(cleric.model.features.flatMap(g => g.items).every(f => f.blocks.length > 0)).toBe(true);
  });

  it('builds a document with no leftover markup or missing values', () => {
    const doc = JSON.stringify(sheetDocDefinition(cleric.model).content);
    expect(doc).not.toContain('{@');
    expect(doc).not.toMatch(/undefined|NaN|\[object Object\]/);
  });

  it('renders to a real PDF with pdfmake', async () => {
    const { default: pdfmake } = await import('pdfmake');
    const fonts = join(process.cwd(), 'node_modules/pdfmake/build/fonts/Roboto');
    pdfmake.setFonts({
      Roboto: {
        normal: join(fonts, 'Roboto-Regular.ttf'), bold: join(fonts, 'Roboto-Medium.ttf'),
        italics: join(fonts, 'Roboto-Italic.ttf'), bolditalics: join(fonts, 'Roboto-MediumItalic.ttf'),
      },
    });
    pdfmake.setUrlAccessPolicy(() => false);
    for (const { model } of [cleric, warlock]) {
      const pdf = await pdfmake.createPdf(sheetDocDefinition(model)).getBuffer();
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      if (process.env.PDF_OUT) writeFileSync(join(process.env.PDF_OUT, `${model.subtitle.split(' · ')[1]}.pdf`), pdf);
    }
  });

  it('names the file after the character, keeping letters of any language', () => {
    expect(pdfFileName('Thalia Ναυσικά')).toBe('Thalia Ναυσικά.pdf');
    expect(pdfFileName('Dr. "Boom" / Bang?')).toBe('Dr. Boom Bang.pdf');
    expect(pdfFileName('???')).toBe('Character.pdf');
  });
});
