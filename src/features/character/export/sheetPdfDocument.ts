/**
 * Lays out a SheetModel as a pdfmake document: A4, black on white, compact. Pure data (no pdfmake
 * runtime here), so it is cheap to test and the PDF library is only loaded when exporting.
 */
import type { Content, ContentTable, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { ProficiencyLevel } from '../../../domain/engine';
import { runIn, type TextBlock } from '../../../rendering/plainText';
import type { FeatureGroup, SheetModel, SpellRow } from './sheetModel';

const INK = '#1b1b1b';
const MUTED = '#6b6b6b';
const ACCENT = '#8a2b1d';
const RULE = '#d6d0c8';
const SHADE = '#f4f1ec';

const ORD = ['Cantrips', '1st level', '2nd level', '3rd level', '4th level', '5th level', '6th level', '7th level', '8th level', '9th level'];
const ABILITY_NAME: Readonly<Record<string, string>> = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };

/** Proficiency markers that render in any font: Expertise, Proficient, Half. */
const MARK: Readonly<Record<ProficiencyLevel, string>> = { none: '', half: 'H', proficient: 'P', expertise: 'E' };

export const signed = (n: number): string => (n >= 0 ? `+${n}` : `${n}`);

/** Thin horizontal rules between rows, no verticals. */
const LIGHT_LAYOUT = {
  hLineWidth: (i: number, node: ContentTable) => (i === 0 || i === node.table.body.length ? 0 : 0.5),
  vLineWidth: () => 0,
  hLineColor: () => RULE,
  paddingLeft: () => 3, paddingRight: () => 3, paddingTop: () => 2, paddingBottom: () => 2,
};

const sectionTitle = (text: string, opts: { pageBreak?: boolean } = {}): Content => ({
  text: text.toUpperCase(), style: 'section', ...(opts.pageBreak ? { pageBreak: 'before' as const } : {}),
});

const subTitle = (text: string): Content => ({ text, style: 'sub' });

function table(head: string[], rows: TableCell[][], widths: (string | number)[], opts: { alignRight?: number[] } = {}): Content {
  const right = new Set(opts.alignRight ?? []);
  const cell = (c: TableCell, i: number): TableCell =>
    (typeof c === 'string' || typeof c === 'number' ? { text: String(c), ...(right.has(i) ? { alignment: 'right' as const } : {}) } : c);
  return {
    table: {
      headerRows: 1, dontBreakRows: true, widths,
      body: [head.map((h, i) => ({ text: h.toUpperCase(), style: 'th', ...(right.has(i) ? { alignment: 'right' as const } : {}) })), ...rows.map(r => r.map(cell))],
    },
    layout: LIGHT_LAYOUT,
    margin: [0, 0, 0, 6],
  };
}

// ── Header and combat strip ──────────────────────────────────────────────────

function header(m: SheetModel): Content[] {
  return [
    { text: m.name, style: 'name' },
    { text: m.subtitle, color: MUTED, fontSize: 10 },
    ...(m.background ? [{ text: `Background: ${m.background}`, color: MUTED, fontSize: 9, margin: [0, 1, 0, 0] as [number, number, number, number] }] : []),
    { canvas: [{ type: 'line', x1: 0, y1: 4, x2: 523, y2: 4, lineWidth: 1.2, lineColor: ACCENT }], margin: [0, 2, 0, 8] },
  ];
}

function statBox(label: string, value: string, hint?: string): TableCell {
  return {
    stack: [
      { text: label.toUpperCase(), fontSize: 6.5, bold: true, color: MUTED },
      { text: value, fontSize: 15, bold: true, color: INK, margin: [0, 1, 0, 0] },
      ...(hint ? [{ text: hint, fontSize: 6.5, color: MUTED }] : []),
    ],
    alignment: 'center', fillColor: SHADE, margin: [0, 3, 0, 3],
  };
}

function combatStrip(m: SheetModel): Content {
  const c = m.combat;
  const hp = `${c.hp.current} / ${c.hp.max}`;
  return {
    table: {
      widths: ['*', '*', '*', '*', '*', 70, '*'],
      body: [[
        statBox('Armor Class', String(c.ac), c.acFormula),
        statBox('Initiative', signed(c.initiative)),
        statBox('Speed', `${c.speed} ft.`),
        statBox('Proficiency', signed(c.proficiencyBonus)),
        statBox('Passive Perc.', String(c.passivePerception)),
        statBox('Hit Points', hp, c.hp.temp ? `+${c.hp.temp} temporary` : undefined),
        statBox('Hit Dice', `${c.hitDice.remaining} / ${c.hitDice.total}`),
      ]],
    },
    layout: { hLineWidth: () => 0, vLineWidth: () => 3, vLineColor: () => '#ffffff', paddingLeft: () => 2, paddingRight: () => 2, paddingTop: () => 0, paddingBottom: () => 0 },
    margin: [-3, 0, -3, 10],
  };
}

// ── Page 1 columns ───────────────────────────────────────────────────────────

function abilitiesTable(m: SheetModel): Content {
  return table(['Ability', 'Score', 'Mod', 'Save'], m.abilities.map(a => [
    { text: ABILITY_NAME[a.ability] ?? a.ability, bold: true },
    String(a.score),
    { text: signed(a.mod), bold: true, alignment: 'right' },
    { text: [signed(a.save), MARK[a.saveLevel] ? { text: `  ${MARK[a.saveLevel]}`, color: ACCENT, bold: true, fontSize: 7 } : ''], alignment: 'right' },
  ]), ['*', 30, 28, 40], { alignRight: [1, 2, 3] });
}

function skillsTable(m: SheetModel): Content {
  return table(['', 'Skill', 'Bonus'], m.skills.map(s => [
    { text: MARK[s.level], color: ACCENT, bold: true, fontSize: 7 },
    { text: [s.name, { text: `  ${s.ability.toUpperCase()}`, color: MUTED, fontSize: 6.5 }] },
    { text: signed(s.bonus), bold: s.level !== 'none' },
  ]), [8, '*', 32], { alignRight: [2] });
}

function rightColumn(m: SheetModel): Content[] {
  const out: Content[] = [];
  if (m.attacks.length) {
    out.push(subTitle('Attacks'), table(['Weapon', 'Hit', 'Damage'], m.attacks.map(a => [
      { text: a.name, bold: true },
      signed(a.bonus),
      { text: a.extra ? [a.damage, { text: `\n+ ${a.extra}`, color: MUTED, fontSize: 7 }] : a.damage },
    ]), ['*', 26, 90], { alignRight: [1] }));
  }
  if (m.resources.length) {
    out.push(subTitle('Limited uses'), table(['Feature', 'Left', 'Recharge'], m.resources.map(r => [
      r.label, `${r.remaining}/${r.max}`, { text: r.recharge, color: MUTED },
    ]), ['*', 30, 56], { alignRight: [1] }));
  }
  if (m.proficiencies.length) {
    out.push(subTitle('Proficiencies & defenses'), {
      stack: m.proficiencies.map(p => ({ text: [{ text: `${p.label}: `, bold: true }, p.value], margin: [0, 0, 0, 2] as [number, number, number, number] })),
      margin: [0, 0, 0, 6],
    });
  }
  return out;
}

// ── Features ─────────────────────────────────────────────────────────────────

function blocksToContent(blocks: TextBlock[]): Content[] {
  return blocks.map((b): Content => {
    switch (b.kind) {
      case 'heading': return { text: b.text, bold: true, italics: true, margin: [0, 2, 0, 1] };
      case 'para': return { text: b.title ? [{ text: `${runIn(b.title)} `, bold: true, italics: true }, b.text] : b.text, margin: [0, 0, 0, 3] };
      case 'list': return { ul: b.items, margin: [0, 0, 0, 3] };
      case 'table': return {
        stack: [
          ...(b.caption ? [{ text: b.caption, bold: true, fontSize: 7.5 }] : []),
          table(b.head.length ? b.head : b.rows[0]?.map(() => '') ?? [], b.rows, (b.head.length ? b.head : b.rows[0] ?? []).map(() => '*')),
        ],
      };
    }
  });
}

function featuresSection(groups: FeatureGroup[]): Content[] {
  if (!groups.length) return [];
  return [
    sectionTitle('Features & traits', { pageBreak: true }),
    ...groups.flatMap(g => [
      subTitle(g.title),
      ...g.items.map((f): Content => ({
        stack: [
          { text: [{ text: f.name, bold: true, fontSize: 9.5 }, ...(f.from ? [{ text: `   ${f.from}`, color: MUTED, fontSize: 7.5 }] : [])], margin: [0, 2, 0, 2] },
          ...blocksToContent(f.blocks),
        ],
        margin: [0, 0, 0, 5],
      })),
    ]),
  ];
}

// ── Spells ───────────────────────────────────────────────────────────────────

function spellCell(sp: SpellRow): TableCell {
  const flags = [sp.concentration ? 'Concentration' : '', sp.ritual ? 'Ritual' : ''].filter(Boolean).join(', ');
  return {
    stack: [
      { text: [{ text: sp.name, bold: true }, ...(flags ? [{ text: `  ${flags}`, color: ACCENT, fontSize: 6.5 }] : [])] },
      { text: [sp.school, sp.status.join(' · ')].filter(Boolean).join(' · '), color: MUTED, fontSize: 6.5 },
    ],
  };
}

function spellsSection(m: SheetModel): Content[] {
  const sc = m.spellcasting;
  if (!sc) return [];
  const out: Content[] = [sectionTitle('Spellcasting', { pageBreak: true })];
  if (sc.lines.length) {
    out.push(table(['Class', 'Ability', 'Save DC', 'Attack', 'Prepared / known', 'Cantrips'], sc.lines.map(l => [
      { text: l.className, bold: true }, l.ability, String(l.saveDc), signed(l.attackBonus),
      l.prepared !== undefined ? `${l.prepared} prepared` : l.known !== undefined ? `${l.known} known` : '—',
      l.cantrips ? String(l.cantrips) : '—',
    ]), ['*', 40, 44, 40, 80, 44]));
  }
  const slots = [
    ...sc.slots.map(s => `${ORD[s.level]}: ${s.remaining}/${s.max}`),
    ...(sc.pact ? [`Pact Magic (${ORD[sc.pact.slotLevel]}): ${sc.pact.remaining}/${sc.pact.slots}, short rest`] : []),
  ];
  if (slots.length) out.push({ text: [{ text: 'Spell slots (left/max)   ', bold: true }, slots.join('    ')], margin: [0, 0, 0, 8] });

  const levels = [...new Set(sc.spells.map(s => s.level))];
  for (const level of levels) {
    const rows = sc.spells.filter(s => s.level === level);
    out.push(subTitle(level === null ? 'Other spells' : ORD[level] ?? `Level ${level}`));
    out.push(table(['Spell', 'Time', 'Range', 'Duration', 'Components'], rows.map(sp => [
      // The Concentration flag sits by the name, so the duration needn't repeat it.
      spellCell(sp), sp.time, sp.range, sp.duration.replace(/^Concentration, up to /, 'up to '), { text: sp.components, fontSize: 7 },
    ]), ['*', 62, 52, 78, 120]));
  }
  return out;
}

// ── Inventory, details, notes ────────────────────────────────────────────────

function inventorySection(m: SheetModel): Content[] {
  const inv = m.inventory;
  const coins = (['pp', 'gp', 'ep', 'sp', 'cp'] as const).filter(k => inv.currency[k]).map(k => `${inv.currency[k]} ${k}`);
  const out: Content[] = [sectionTitle('Inventory', { pageBreak: true })];
  out.push({
    text: [
      { text: 'Currency: ', bold: true }, coins.length ? coins.join(', ') : 'none',
      { text: '      Attuned: ', bold: true }, `${inv.attuned} / ${inv.attunementLimit}`,
    ],
    margin: [0, 0, 0, 6],
  });
  if (inv.items.length) {
    out.push(table(['Item', 'Qty', 'Equipped', 'Attuned', 'Weight'], inv.items.map(i => [
      { text: [{ text: i.name, bold: i.equipped }, ...(i.rarity ? [{ text: `  ${i.rarity}`, color: MUTED, fontSize: 7 }] : [])] },
      String(i.quantity), i.equipped ? 'Yes' : '', i.attuned ? 'Yes' : '',
      i.weight !== undefined ? `${Math.round(i.weight * i.quantity * 100) / 100} lb.` : '',
    ]), ['*', 28, 46, 44, 46], { alignRight: [1, 4] }));
  } else {
    out.push({ text: 'No items.', color: MUTED });
  }
  return out;
}

function detailsSection(m: SheetModel): Content[] {
  if (!m.details.length && !m.notes) return [];
  return [
    sectionTitle('Details & notes'),
    ...m.details.map((d): Content => ({ text: [{ text: `${d.label}: `, bold: true }, d.value], margin: [0, 0, 0, 3] })),
    ...(m.notes ? [{ text: m.notes, margin: [0, 4, 0, 0] as [number, number, number, number] }] : []),
  ];
}

// ── Document ─────────────────────────────────────────────────────────────────

export function sheetDocDefinition(m: SheetModel): TDocumentDefinitions {
  return {
    pageSize: 'A4',
    pageMargins: [36, 36, 36, 40],
    info: { title: `${m.name} — character sheet`, creator: 'DnD Companion' },
    defaultStyle: { font: 'Roboto', fontSize: 8.5, color: INK, lineHeight: 1.15 },
    styles: {
      name: { fontSize: 20, bold: true, color: INK },
      section: { fontSize: 10, bold: true, color: ACCENT, characterSpacing: 1, margin: [0, 6, 0, 6] },
      sub: { fontSize: 9, bold: true, color: INK, margin: [0, 4, 0, 3] },
      th: { fontSize: 6.5, bold: true, color: MUTED },
    },
    footer: (page: number, pages: number): Content => ({
      columns: [
        { text: m.name, color: MUTED, fontSize: 7 },
        { text: `${page} / ${pages}`, alignment: 'right', color: MUTED, fontSize: 7 },
      ],
      margin: [36, 12, 36, 0],
    }),
    content: [
      ...header(m),
      combatStrip(m),
      {
        columns: [
          { width: 200, stack: [subTitle('Abilities & saves'), abilitiesTable(m), subTitle('Skills'), skillsTable(m)] },
          { width: '*', stack: rightColumn(m) },
        ],
        columnGap: 18,
      },
      { text: 'E expertise · P proficient · H half proficiency', color: MUTED, fontSize: 6.5, margin: [0, 2, 0, 0] },
      ...detailsSection(m),
      ...featuresSection(m.features),
      ...spellsSection(m),
      ...inventorySection(m),
    ],
  };
}

/** "Thalia Brightwood.pdf" — letters of any language, digits, spaces, dot, dash and underscore. */
export function pdfFileName(name: string): string {
  const safe = name.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return `${safe || 'Character'}.pdf`;
}
