/**
 * `additionalSpells` → spell effects + spell choices. One block = one set of grants; a multi-block
 * array (Elf lineages, Magic Initiate's class lists) is a "pick one" handled by the entity compiler.
 *
 * Shapes handled:
 *   known / innate / prepared / expanded : { <levelKey>: <spells> }
 *   levelKey : "1".."20" (character level; class level for class content), "_" (always), "s1".."s9" (spell slot level)
 *   spells   : ["light#c", { choose: "level=0|class=Wizard", count }]  or
 *              { daily: { "1": [...], "1e": [...] }, rest: {...}, will: [...], ritual: [...], _: [...] }
 *   ability  : "cha" | { choose: ["int","wis","cha"] }
 */
import { SPELL_ABILITY_CHOICE, type Recharge, type ScalingValue, type SpellEffect, type SpellGrantMode } from '../../domain/engine';
import { isAbility, spellRef } from './names';
import { asNumber, asStrings, emptyPiece, isRaw, type ChoiceIds, type Piece, type Raw } from './piece';

const MODES: Record<string, SpellGrantMode> = { known: 'known', innate: 'innate', prepared: 'alwaysPrepared', expanded: 'expanded' };

/** Full-caster level at which you first get slots of a given spell level — used for "sN" keys. */
const SLOT_LEVEL_GATE = [0, 1, 3, 5, 7, 9, 11, 13, 15, 17];

function levelGate(key: string): number | undefined | null {
  if (key === '_') return undefined;
  if (/^s\d$/.test(key)) { const g = SLOT_LEVEL_GATE[Number(key.slice(1))]; return g > 1 ? g : undefined; }
  if (/^\d+$/.test(key)) return Number(key) > 1 ? Number(key) : undefined;
  return null; // unknown key
}

interface Usage { uses?: ScalingValue; recharge?: Recharge }

const ORDINAL = ['cantrip', '1st-level', '2nd-level', '3rd-level', '4th-level', '5th-level', '6th-level', '7th-level', '8th-level', '9th-level'];
const SCHOOL: Record<string, string> = { A: 'abjuration', C: 'conjuration', D: 'divination', E: 'enchantment', V: 'evocation', I: 'illusion', N: 'necromancy', T: 'transmutation' };

/** "level=0|class=Wizard", 2 → "2 Wizard cantrips"; "level=1|school=E;D" → "a 1st-level enchantment or divination spell". */
export function describeSpellFilter(filter: string, count: number): string {
  const parts = Object.fromEntries(filter.split('|').map(p => p.split('=') as [string, string]));
  const levels = (parts.level ?? '').split(';').filter(Boolean).map(Number);
  const classes = (parts.class ?? '').split(';').filter(Boolean).map(c => c.charAt(0).toUpperCase() + c.slice(1));
  const schools = (parts.school ?? '').split(';').filter(Boolean).map(s => SCHOOL[s] ?? s);
  const cantrip = levels.length === 1 && levels[0] === 0;
  const level = cantrip ? '' : levels.length ? `${levels.map(l => ORDINAL[l] ?? `${l}th-level`).join(' or ')} ` : '';
  const kind = cantrip ? (count > 1 ? 'cantrips' : 'cantrip') : count > 1 ? 'spells' : 'spell';
  const qualifiers = [schools.join(' or '), classes.join(' or ')].filter(Boolean).join(' ');
  return `${count > 1 ? count : 'a'} ${level}${qualifiers ? `${qualifiers} ` : ''}${kind}`.replace(/\s+/g, ' ').trim();
}

export function compileAdditionalSpells(block: Raw, ids: ChoiceIds, defaultSource: string): Piece {
  const p = emptyPiece();

  // Spellcasting ability: fixed, or a choice every spell in this block reads.
  let ability: SpellEffect['ability'];
  if (typeof block.ability === 'string' && isAbility(block.ability)) {
    ability = block.ability;
  } else if (isRaw(block.ability) && Array.isArray(block.ability.choose)) {
    const from = asStrings(block.ability.choose).filter(isAbility);
    ability = 'choice';
    p.choices.push({
      id: SPELL_ABILITY_CHOICE,
      prompt: 'Spellcasting ability for these spells',
      count: 1,
      options: from.map(a => ({ id: a, label: a.toUpperCase() })),
    });
  }

  const addList = (list: unknown[], mode: SpellGrantMode, minLevel: number | undefined, usage: Usage) => {
    for (const item of list) {
      const grant = { mode, ...(ability ? { ability } : {}), ...(minLevel ? { minLevel } : {}), ...usage };
      if (typeof item === 'string') {
        p.effects.push({ kind: 'spell', spell: spellRef(item, defaultSource), ...grant });
      } else if (isRaw(item) && typeof item.choose === 'string') {
        const count = asNumber(item.count, 1);
        p.choices.push({
          id: ids.next('spell'),
          prompt: `Choose ${describeSpellFilter(item.choose, count)}`,
          count,
          options: { query: 'spell', filter: item.choose, grant },
          ...(minLevel ? { minLevel } : {}),
        });
      } else if (isRaw(item) && isRaw(item.choose) && Array.isArray(item.choose.from)) {
        // A pick from a fixed list (Initiate of High Sorcery): static options.
        const count = asNumber(item.choose.count ?? item.count, 1);
        const refs = asStrings(item.choose.from).map(s => spellRef(s, defaultSource));
        p.choices.push({
          id: ids.next('spell'),
          prompt: `Choose ${count} spell(s)`,
          count,
          options: refs.map(ref => ({ id: `${ref.name}|${ref.source}`.toLowerCase(), label: ref.name, effects: [{ kind: 'spell', spell: ref, ...grant }] })),
          ...(minLevel ? { minLevel } : {}),
        });
      } else if (isRaw(item) && item.all) {
        // "All spells matching X": only meaningful for expanded spell lists, which the sheet doesn't need.
        if (mode !== 'expanded') p.unsupported.push(`"all spells matching ${JSON.stringify(item.all)}" grant`);
      } else {
        p.unsupported.push(`spell entry ${JSON.stringify(item).slice(0, 60)}`);
      }
    }
  };

  const addUsageBlock = (value: unknown, mode: SpellGrantMode, minLevel: number | undefined) => {
    if (Array.isArray(value)) { addList(value, mode, minLevel, {}); return; }
    if (!isRaw(value)) return;
    for (const [usageKey, inner] of Object.entries(value)) {
      if (usageKey === 'daily' || usageKey === 'rest') {
        const recharge: Recharge = usageKey === 'daily' ? 'longRest' : 'shortRest';
        for (const [n, list] of Object.entries(isRaw(inner) ? inner : {})) {
          // "1" and "1e" ("1/day each") are both tracked per spell.
          addList(Array.isArray(list) ? list : [], mode, minLevel, { uses: parseInt(n, 10) || 1, recharge });
        }
      } else if (usageKey === 'will' || usageKey === 'ritual' || usageKey === '_') {
        addList(Array.isArray(inner) ? inner : [], mode, minLevel, {});
      } else {
        p.unsupported.push(`spell usage "${usageKey}"`);
      }
    }
  };

  for (const [key, mode] of Object.entries(MODES)) {
    const byLevel = block[key];
    if (!isRaw(byLevel)) continue;
    for (const [lk, value] of Object.entries(byLevel)) {
      const gate = levelGate(lk);
      if (gate === null) { p.unsupported.push(`spell level key "${lk}"`); continue; }
      addUsageBlock(value, mode, gate);
    }
  }
  return p;
}
