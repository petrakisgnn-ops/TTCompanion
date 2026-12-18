/**
 * 5etools text without React: inline `{@tag …}` markup to plain text, and entry trees to simple
 * blocks (paragraphs, lists, tables) for output that isn't the DOM, such as the character PDF.
 * Display rules match the React tag handlers in ./handlers.
 */
import type { Entry, EntryNode } from '../domain/reference/types';
import { tokenizeInline } from './parser';

const ATK_TEXT: Readonly<Record<string, string>> = {
  mw: 'Melee Weapon Attack:', rw: 'Ranged Weapon Attack:', 'mw,rw': 'Melee or Ranged Weapon Attack:',
  'rw,mw': 'Melee or Ranged Weapon Attack:', ms: 'Melee Spell Attack:', rs: 'Ranged Spell Attack:',
  ma: 'Melee Attack:', ra: 'Ranged Attack:',
};

const signed = (raw: string | undefined) => { const n = Number(raw ?? '0'); return `${n >= 0 ? '+' : ''}${n}`; };

/** Tags whose text is in the first argument but may itself hold markup. */
const NESTED = new Set(['b', 'bold', 'i', 'italic', 's', 'strike', 'u', 'note']);
/** Tags that always show their first argument ({@book chapter 7|XPHB|7}, {@filter …|spells|class=Cleric}). */
const FIRST_ARG = new Set(['filter', 'quickref', 'book', 'adventure', 'area', 'deck', 'card', 'legroup', 'coinflip', 'dice', 'damage', 'sup', 'sub', 'code', 'kbd']);

function tagText(tag: string, args: string[]): string {
  if (NESTED.has(tag)) return inlineToText(args[0] ?? '');
  if (FIRST_ARG.has(tag)) return args[0] ?? '';
  switch (tag) {
    case 'atk': return ATK_TEXT[args[0] ?? ''] ?? `${args[0] ?? ''} Attack:`;
    case 'h': return 'Hit: ';
    case 'hit': case 'd20': return signed(args[0]);
    case 'dc': return `DC ${args[0] ?? ''}`;
    case 'recharge': { const n = Number(args[0] ?? '6'); return n >= 6 ? '(Recharge 6)' : `(Recharge ${n}–6)`; }
    case 'chance': return `${args[0] ?? ''}%`;
    // {@scaledamage 2d6;3d6|1-9|1d6}: the amount added per level.
    case 'scaledamage': case 'scaledice': return args[2] || args[0] || '';
    // {@subclass Life|Cleric|XPHB|XPHB|Life Domain}: short name | class | sources | display.
    case 'subclass': return args[4] || args[0] || '';
    // Entity links ({@spell fireball|xphb|display text}) show their display text, else the name.
    default: return args.length >= 3 && args[2] ? args[2] : (args[0] ?? '');
  }
}

/** Inline markup to plain text: `{@spell fireball|xphb}` → "fireball", `{@dc 15}` → "DC 15". */
export function inlineToText(text: string): string {
  return tokenizeInline(text).map(t => (t.kind === 'text' ? t.text : tagText(t.tag, t.args))).join('');
}

export type TextBlock =
  | { kind: 'heading'; text: string }
  /** A paragraph; `title` is a run-in heading ("Title. text"). */
  | { kind: 'para'; text: string; title?: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; caption?: string; head: string[]; rows: string[][] };

/** Nodes that point at other features (granted and shown on their own) or that have no text. */
const SKIPPED = new Set(['refClassFeature', 'refSubclassFeature', 'refOptionalfeature', 'refFeat', 'image', 'gallery', 'hr']);

const ABILITY_NAMES: Readonly<Record<string, string>> = {
  str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma',
};
const abilities = (node: EntryNode) =>
  ((node.attributes as string[] | undefined) ?? []).map(a => ABILITY_NAMES[a] ?? a).join(' or ');

/** Everything in an entry as one line of text (for list items and table cells). */
export function entryToText(entry: Entry | undefined): string {
  if (entry === undefined || entry === null) return '';
  if (typeof entry === 'string') return inlineToText(entry);
  if (typeof entry !== 'object') return String(entry);
  if (entry.type === 'cell') {
    const roll = entry.roll as { exact?: number; min?: number; max?: number } | undefined;
    if (roll) return roll.exact !== undefined ? String(roll.exact) : `${roll.min ?? ''}–${roll.max ?? ''}`;
    return entryToText(entry.entry);
  }
  return entriesToBlocks([entry]).map(blockToText).join(' ');
}

/** A run-in heading with its stop: "Darkvision." but "Ability Scores:" stays as it is. */
export const runIn = (title: string): string => (/[.:!?]$/.test(title.trim()) ? title.trim() : `${title.trim()}.`);

function blockToText(b: TextBlock): string {
  switch (b.kind) {
    case 'heading': return runIn(b.text);
    case 'para': return b.title ? `${runIn(b.title)} ${b.text}` : b.text;
    case 'list': return b.items.join('; ');
    case 'table': return b.rows.map(r => r.join(' ')).join('; ');
  }
}

/** An entry tree as a flat list of blocks, in reading order. */
export function entriesToBlocks(entries: readonly Entry[] | undefined): TextBlock[] {
  const out: TextBlock[] = [];
  for (const e of entries ?? []) addEntry(e, out);
  return out;
}

function addEntry(entry: Entry, out: TextBlock[]): void {
  if (typeof entry === 'string') { out.push({ kind: 'para', text: inlineToText(entry) }); return; }
  if (!entry || typeof entry !== 'object' || SKIPPED.has(entry.type)) return;

  switch (entry.type) {
    case 'list':
      out.push({ kind: 'list', items: (entry.items ?? []).map(listItemText).filter(Boolean) });
      return;
    case 'table':
      out.push({
        kind: 'table',
        ...(typeof entry.caption === 'string' && entry.caption ? { caption: inlineToText(entry.caption) } : {}),
        head: (entry.colLabels ?? []).map(inlineToText),
        rows: (entry.rows ?? []).map(row => (Array.isArray(row) ? row : []).map(entryToText)),
      });
      return;
    case 'abilityDc':
      out.push({ kind: 'para', title: entry.name ? inlineToText(entry.name) : 'Save DC', text: `8 + your proficiency bonus + your ${abilities(entry)} modifier` });
      return;
    case 'abilityAttackMod':
      out.push({ kind: 'para', title: entry.name ? inlineToText(entry.name) : 'Attack modifier', text: `your proficiency bonus + your ${abilities(entry)} modifier` });
      return;
    case 'item':
      out.push({ kind: 'para', ...(entry.name ? { title: inlineToText(entry.name) } : {}), text: itemBody(entry) });
      return;
  }

  // Named containers (entries, section, inset, variant, …): the name runs into the first paragraph.
  const start = out.length;
  for (const child of entry.entries ?? []) addEntry(child, out);
  if (typeof entry.entry === 'string') out.push({ kind: 'para', text: inlineToText(entry.entry) });
  if (!entry.name) return;
  const title = inlineToText(entry.name);
  const first = out[start];
  if (first?.kind === 'para' && !first.title) out[start] = { ...first, title };
  else out.splice(start, 0, { kind: 'heading', text: title });
}

function itemBody(node: EntryNode): string {
  if (typeof node.entry === 'string') return inlineToText(node.entry);
  return (node.entries ?? []).map(entryToText).join(' ');
}

function listItemText(item: Entry): string {
  if (typeof item === 'string') return inlineToText(item);
  if (item && typeof item === 'object' && (item.type === 'item' || item.type === 'itemSub')) {
    const body = itemBody(item);
    return item.name ? `${runIn(inlineToText(item.name))} ${body}` : body;
  }
  return entryToText(item);
}
