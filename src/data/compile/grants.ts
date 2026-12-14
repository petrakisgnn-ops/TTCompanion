/**
 * One compiler per raw 5etools grant key. Each takes ONE block (an element of the key's array —
 * multi-element arrays are "pick one alternative", handled by the entity compiler) and returns a
 * Piece. Faithful to `from` restrictions and counts; anything not expressible is reported,
 * never guessed.
 */
import type { ChoiceDef, ChoiceOption, DefenseType, Effect, ProficiencyCategory } from '../../domain/engine';
import { SKILLS } from '../../domain/engine';
import { ALL_LANGUAGES, EXOTIC_LANGUAGES, STANDARD_LANGUAGES } from '../../domain/rules/languages';
import { ALL_TOOLS, ARTISAN_TOOLS, GAMING_SETS, MUSICAL_INSTRUMENTS } from '../../domain/rules/tools';
import { armorName, isAbility, languageName, skillName, tagRef, titleCase, toolName, weaponName } from './names';
import { asNumber, asStrings, emptyPiece, isRaw, type ChoiceIds, type Piece, type Raw } from './piece';
import { featCategoryLabel, featFeatureId } from './ids';

export type BlockCompiler = (block: Raw, ids: ChoiceIds) => Piece;

const prof = (category: ProficiencyCategory, value: string, level?: 'expertise'): Effect =>
  ({ kind: 'proficiency', category, value, ...(level ? { level } : {}) });

const listOptions = (category: ProficiencyCategory, names: readonly string[], idPrefix = ''): ChoiceOption[] =>
  names.map(n => ({ id: `${idPrefix}${n}`, label: n, effects: [prof(category, n)] }));

const choice = (id: string, prompt: string, count: number, options: ChoiceDef['options']): ChoiceDef =>
  ({ id, prompt, count, options });

const ABILITY_LABEL: Record<string, string> = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };

// ── Ability scores ──────────────────────────────────────────────────────────

export const compileAbility: BlockCompiler = (block, ids) => {
  const p = emptyPiece();
  const cap = asNumber(block.max, 20);
  for (const [k, v] of Object.entries(block)) {
    if (isAbility(k) && typeof v === 'number') p.effects.push({ kind: 'abilityScore', ability: k, op: 'add', value: v, ...(cap !== 20 ? { cap } : {}) });
  }
  const ch = block.choose;
  if (!isRaw(ch)) return p;

  if (isRaw(ch.weighted)) {
    // 2024 backgrounds: weights [2,1] = "+2 to one, +1 to a different one"; [1,1,1] = three different.
    const from = asStrings(ch.weighted.from).filter(isAbility);
    const weights = Array.isArray(ch.weighted.weights) ? ch.weighted.weights.filter((w): w is number => typeof w === 'number') : [];
    const local = weights.map(() => ids.next('asi'));
    weights.forEach((w, i) => {
      p.choices.push({
        id: local[i],
        prompt: `+${w} to ${i === 0 ? 'one ability' : 'a different ability'}`,
        count: 1,
        options: from.map(a => ({ id: a, label: ABILITY_LABEL[a], effects: [{ kind: 'abilityScore', ability: a, op: 'add', value: w, ...(cap !== 20 ? { cap } : {}) }] })),
        distinctFrom: local.filter((_, j) => j !== i),
      });
    });
    return p;
  }

  const from = asStrings(ch.from).filter(isAbility);
  const count = asNumber(ch.count, 1);
  const amount = asNumber(ch.amount, 1);
  p.choices.push({
    id: ids.next('asi'),
    prompt: count > 1 ? `+${amount} to ${count} different abilities` : `+${amount} to one ability`,
    count,
    options: from.map(a => ({ id: a, label: ABILITY_LABEL[a], effects: [{ kind: 'abilityScore', ability: a, op: 'add', value: amount, ...(cap !== 20 ? { cap } : {}) }] })),
  });
  return p;
};

// ── Skills, saves, expertise ────────────────────────────────────────────────

export const compileSkills: BlockCompiler = (block, ids) => {
  const p = emptyPiece();
  for (const [k, v] of Object.entries(block)) {
    if (k === 'any' || k === 'anySkill') {
      p.choices.push(choice(ids.next('skill'), `Gain proficiency in ${asNumber(v, 1)} skill(s) of your choice`, asNumber(v, 1), { query: 'skill' }));
    } else if (k === 'choose' && isRaw(v)) {
      const from = asStrings(v.from).map(skillName);
      const n = asNumber(v.count, 1);
      p.choices.push(choice(ids.next('skill'), `Choose ${n} skill(s): ${from.join(', ')}`, n, { query: 'skill', from }));
    } else if (v === true) {
      p.effects.push(prof('skill', skillName(k)));
    }
  }
  return p;
};

export const compileSaves: BlockCompiler = (block, ids) => {
  const p = emptyPiece();
  for (const [k, v] of Object.entries(block)) {
    if (k === 'choose' && isRaw(v)) {
      const from = asStrings(v.from).filter(isAbility);
      p.choices.push(choice(ids.next('save'), 'Saving throw proficiency', asNumber(v.count, 1),
        from.map(a => ({ id: a, label: ABILITY_LABEL[a], effects: [prof('save', a)] }))));
    } else if (isAbility(k) && v === true) {
      p.effects.push(prof('save', k));
    }
  }
  return p;
};

export const compileExpertise: BlockCompiler = (block, ids) => {
  const p = emptyPiece();
  for (const [k, v] of Object.entries(block)) {
    if (k === 'anyProficientSkill' || k === 'any') {
      const n = asNumber(v, 1);
      p.choices.push(choice(ids.next('expertise'), `Expertise in ${n} skill(s) you're proficient in`, n, { query: 'skill', level: 'expertise' }));
    } else if (v === true) {
      p.effects.push(prof('skill', skillName(k), 'expertise'));
    }
  }
  return p;
};

// ── Languages & tools ───────────────────────────────────────────────────────

function expandLanguages(from: string[]): string[] {
  return [...new Set(from.flatMap(k => (k === 'other' || k === 'anyStandard' || k === 'any' ? ALL_LANGUAGES : [languageName(k)])))];
}

export const compileLanguages: BlockCompiler = (block, ids) => {
  const p = emptyPiece();
  const pick = (n: number, names: readonly string[], prompt: string) =>
    p.choices.push(choice(ids.next('language'), prompt, n, listOptions('language', names)));
  for (const [k, v] of Object.entries(block)) {
    if (k === 'anyStandard') pick(asNumber(v, 1), STANDARD_LANGUAGES, `${asNumber(v, 1)} standard language(s)`);
    else if (k === 'anyExotic') pick(asNumber(v, 1), EXOTIC_LANGUAGES, `${asNumber(v, 1)} exotic language(s)`);
    else if (k === 'any' || k === 'anyLanguage') pick(asNumber(v, 1), ALL_LANGUAGES, `${asNumber(v, 1)} language(s) of your choice`);
    else if (k === 'other') { if (v) pick(1, ALL_LANGUAGES, 'One extra language of your choice'); }
    else if (k === 'choose' && isRaw(v)) pick(asNumber(v.count, 1), expandLanguages(asStrings(v.from)), 'Choose a language');
    else if (v === true) p.effects.push(prof('language', languageName(k)));
  }
  return p;
};

const TOOL_GROUPS: Record<string, readonly string[]> = {
  anyArtisansTool: ARTISAN_TOOLS, anyGamingSet: GAMING_SETS, anyMusicalInstrument: MUSICAL_INSTRUMENTS, any: ALL_TOOLS, anyTool: ALL_TOOLS,
};
const GROUP_PROMPT: Record<string, string> = {
  anyArtisansTool: "artisan's tool(s)", anyGamingSet: 'gaming set(s)', anyMusicalInstrument: 'musical instrument(s)', any: 'tool(s)', anyTool: 'tool(s)',
};

export const compileTools: BlockCompiler = (block, ids) => {
  const p = emptyPiece();
  for (const [k, v] of Object.entries(block)) {
    if (TOOL_GROUPS[k]) {
      const n = asNumber(v, 1);
      p.choices.push(choice(ids.next('tool'), `${n} ${GROUP_PROMPT[k]} of your choice`, n, listOptions('tool', TOOL_GROUPS[k])));
    } else if (k === 'choose' && isRaw(v)) {
      const from = [...new Set(asStrings(v.from).flatMap(t => TOOL_GROUPS[t] ?? [toolName(t)]))];
      p.choices.push(choice(ids.next('tool'), 'Choose a tool', asNumber(v.count, 1), listOptions('tool', from)));
    } else if (v === true) {
      p.effects.push(prof('tool', toolName(k)));
    }
  }
  return p;
};

/** `skillToolLanguageProficiencies`: one choice whose options mix skills, tools and languages. */
export const compileSkillToolLanguage: BlockCompiler = (block, ids) => {
  const p = emptyPiece();
  const optionsFor = (from: string[]): ChoiceOption[] => from.flatMap(k => {
    if (k === 'anySkill') return listOptions('skill', SKILLS, 'skill:');
    if (k === 'anyTool') return listOptions('tool', ALL_TOOLS, 'tool:');
    if (k === 'anyLanguage') return listOptions('language', ALL_LANGUAGES, 'language:');
    if (k === 'anyArtisansTool') return listOptions('tool', ARTISAN_TOOLS, 'tool:');
    return [];
  });
  const groups = Array.isArray(block.choose) ? block.choose.filter(isRaw) : [];
  for (const g of groups) {
    const from = asStrings(g.from);
    p.choices.push(choice(ids.next('proficiency'), `Choose ${asNumber(g.count, 1)}: ${from.map(f => f.replace(/^any/, '').toLowerCase()).join(' or ')}`, asNumber(g.count, 1), optionsFor(from)));
  }
  for (const [k, v] of Object.entries(block)) {
    if (k === 'choose') continue;
    if (typeof v === 'number') p.choices.push(choice(ids.next('proficiency'), `${v} ${k.replace(/^any/, '').toLowerCase()}(s) of your choice`, v, optionsFor([k])));
  }
  return p;
};

// ── Weapons & armor ─────────────────────────────────────────────────────────

export const compileWeapons: BlockCompiler = (block, ids) => {
  const p = emptyPiece();
  for (const [k, v] of Object.entries(block)) {
    if (k === 'choose' && isRaw(v)) {
      if (v.fromFilter) { p.unsupported.push(`weapon choice by filter ${JSON.stringify(v.fromFilter)}`); continue; }
      const from = asStrings(v.from).map(weaponName);
      p.choices.push(choice(ids.next('weapon'), 'Choose a weapon', asNumber(v.count, 1), listOptions('weapon', from)));
    } else if (v === true) {
      p.effects.push(prof('weapon', weaponName(k)));
    }
  }
  return p;
};

export const compileArmor: BlockCompiler = block => {
  const p = emptyPiece();
  for (const [k, v] of Object.entries(block)) if (v === true) p.effects.push(prof('armor', armorName(k)));
  return p;
};

// ── Defenses, senses, speed ─────────────────────────────────────────────────

/** resist / immune / vulnerable / conditionImmune arrays mix plain strings and `{choose}` blocks — so they take the whole array. */
export function compileDefenses(type: DefenseType, raw: unknown, ids: ChoiceIds): Piece {
  const p = emptyPiece();
  for (const item of Array.isArray(raw) ? raw : []) {
    if (typeof item === 'string') {
      p.effects.push({ kind: 'defense', type, value: titleCase(item) });
    } else if (isRaw(item) && isRaw(item.choose)) {
      const from = asStrings(item.choose.from);
      p.choices.push(choice(ids.next(type), `Choose ${type === 'conditionImmunity' ? 'a condition immunity' : `a damage ${type}`}`, asNumber(item.choose.count, 1),
        from.map(d => ({ id: d, label: titleCase(d), effects: [{ kind: 'defense', type, value: titleCase(d) }] }))));
    } else if (isRaw(item)) {
      p.unsupported.push(`${type} entry ${JSON.stringify(item).slice(0, 80)}`);
    }
  }
  return p;
}

export function compileSense(sense: string, raw: unknown): Piece {
  const p = emptyPiece();
  if (typeof raw === 'number') p.effects.push({ kind: 'sense', sense, range: raw });
  return p;
}

/** `senses: [{ blindsight: 15 }]` (feats). */
export const compileSensesBlock: BlockCompiler = block => {
  const p = emptyPiece();
  for (const [k, v] of Object.entries(block)) if (typeof v === 'number') p.effects.push({ kind: 'sense', sense: k, range: v });
  return p;
};

/** `speed: 30` or `{ walk: 30, fly: true }` (`true` = equal to walking speed). */
export function compileSpeed(raw: unknown): Piece {
  const p = emptyPiece();
  if (typeof raw === 'number') { p.effects.push({ kind: 'speed', mode: 'walk', value: raw }); return p; }
  if (!isRaw(raw)) return p;
  const walk = asNumber(raw.walk, 30);
  for (const [mode, v] of Object.entries(raw)) {
    if (typeof v === 'number') p.effects.push({ kind: 'speed', mode, value: v });
    else if (v === true) p.effects.push({ kind: 'speed', mode, value: walk });
    else if (isRaw(v) && typeof v.number === 'number') p.effects.push({ kind: 'speed', mode, value: v.number });
  }
  return p;
}

// ── Feats granted by species/backgrounds ────────────────────────────────────

export const compileFeatsGrant: BlockCompiler = (block, ids) => {
  const p = emptyPiece();
  for (const [k, v] of Object.entries(block)) {
    if (k === 'anyFromCategory' && isRaw(v)) {
      const cats = asStrings(v.category).map(featCategoryLabel);
      p.choices.push(choice(ids.next('feat'), `Gain a feat (${cats.join(' or ')})`, asNumber(v.count, 1), { query: 'feat', categories: cats }));
    } else if (k === 'any') {
      p.choices.push(choice(ids.next('feat'), 'Gain a feat of your choice', asNumber(v, 1), { query: 'feat' }));
    } else if (v === true) {
      p.grants.push(featFeatureId(tagRef(k)));
    }
  }
  return p;
};
