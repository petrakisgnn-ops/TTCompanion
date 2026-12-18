/**
 * Export a character sheet as a PDF download. Looks up the items and spells the sheet needs,
 * builds the model and the document, then loads the PDF library (only now, so it never weighs
 * on normal page loads) and saves the file.
 */
import { db } from '../../../data/db';
import { refKey, type RefId, type Spell } from '../../../domain/reference/types';
import type { ActiveCharacter } from '../engine/useActiveCharacter';
import { resolveItems } from '../useResolvedItems';
import { bookSpells } from '../v2/spellbookRules';
import { buildSheetModel, type SheetModel } from './sheetModel';
import { pdfFileName, sheetDocDefinition } from './sheetPdfDocument';

type SheetSource = Pick<ActiveCharacter, 'record' | 'sheet' | 'view' | 'compiled'>;

/** Every spell the character has, from every list (learned, prepared, granted, spellbook). */
function spellRefs(ch: SheetSource, spellbook: RefId[]): RefId[] {
  const all = [...ch.record.learnedSpells, ...ch.record.play.preparedSpells, ...ch.sheet.spells.map(s => s.spell), ...spellbook];
  const seen = new Set<string>();
  return all.filter(r => !seen.has(refKey(r)) && !!seen.add(refKey(r)));
}

export async function gatherSheetModel(ch: SheetSource): Promise<SheetModel> {
  const spellbook = ch.sheet.spellcasting
    .filter(line => line.spellbook)
    .flatMap(line => bookSpells(ch.record, ch.sheet, line, ch.compiled).map(b => b.ref));
  const refs = spellRefs(ch, spellbook);
  const [items, found] = await Promise.all([
    resolveItems(ch.record.inventory.map(i => i.itemRef), ch.record.customItems),
    refs.length ? db.spells.bulkGet(refs.map(refKey)) : Promise.resolve([]),
  ]);
  const spells = new Map<string, Spell>();
  found.forEach((sp, i) => { if (sp) spells.set(refKey(refs[i]), sp); });
  return buildSheetModel({ record: ch.record, sheet: ch.sheet, view: ch.view, items, spells, spellbook });
}

export async function exportSheetPdf(ch: SheetSource): Promise<void> {
  const model = await gatherSheetModel(ch);
  const [{ default: pdfMake }, { default: vfs }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);
  pdfMake.addVirtualFileSystem(vfs);
  await pdfMake.createPdf(sheetDocDefinition(model)).download(pdfFileName(model.name));
}
