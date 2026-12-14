/**
 * Old `Character` → new `CharacterRecord`, best effort and non-destructive (the caller keeps the
 * old record). The old model stored RESULTS (final ability scores, flat proficiency lists), not
 * where they came from, so choices are inferred by answering the engine's pending choices from
 * the old picks. Whatever can't be inferred stays a pending choice, listed in `notes`.
 */
import { derive, setDecision, type AbilityScoreSet, type CharacterBuild, type ChoiceOption, type ContentIndex, type DerivedSheet, type Effect, type PendingChoice } from '../engine';
import { ABILITIES } from '../engine';
import { refKey } from '../reference/types';
import type { Character } from './types';
import { emptyPlayState, toEngineBuild, type CharacterRecord } from './record';

export interface MigrationResult {
  record: CharacterRecord;
  /** Human-readable list of what needs the player's attention. */
  notes: string[];
  /** Choices the player still has to make. */
  pending: PendingChoice[];
}

const lc = (s: string) => s.toLowerCase();

/** Everything an option would give, as comparable keys ("skill:stealth", "feat:alert|xphb", …). */
function optionKeys(o: ChoiceOption): string[] {
  const keys = [lc(o.id), ...(o.features ?? []).map(lc)];
  for (const e of o.effects ?? []) {
    if (e.kind === 'proficiency') keys.push(`${e.category}${e.level === 'expertise' ? '+expertise' : ''}:${lc(e.value)}`);
    if (e.kind === 'spell') keys.push(`spell:${refKey(e.spell)}`);
  }
  return keys;
}

/** Old picks as the same keys, each consumable once. */
function oldPickPool(old: Character): Map<string, number> {
  const pool = new Map<string, number>();
  const add = (k: string) => pool.set(k, (pool.get(k) ?? 0) + 1);
  for (const s of old.proficiencies.skills) add(`skill:${lc(s)}`);
  for (const s of old.proficiencies.expertise ?? []) add(`skill+expertise:${lc(s)}`);
  for (const t of old.proficiencies.tools) add(`tool:${lc(t)}`);
  for (const l of old.proficiencies.languages) add(`language:${lc(l)}`);
  for (const s of old.proficiencies.saves) add(`save:${lc(s)}`);
  for (const f of old.feats ?? []) add(`feat:${refKey(f)}`);
  for (const o of old.optionalFeatures ?? []) { add(refKey(o)); add(`optional:${refKey(o)}`); }
  for (const ids of Object.values(old.featureChoices ?? {})) for (const id of ids) add(`classfeature:${lc(id)}`);
  for (const s of old.knownSpells ?? []) if (s.grantedBy) add(`spell:${refKey(s)}`);
  for (const cl of old.classes) if (cl.subclass) add(`subclass@${refKey(cl.classRef)}:${refKey(cl.subclass)}`);
  return pool;
}

/** Keys the sheet already has (a pick shouldn't duplicate a fixed grant). */
function alreadyHas(sheet: DerivedSheet, key: string): boolean {
  const [kind, value] = key.split(':');
  if (kind === 'skill') return Object.entries(sheet.skills).some(([n, s]) => lc(n) === value && (s.level === 'proficient' || s.level === 'expertise'));
  if (kind === 'skill+expertise') return Object.entries(sheet.skills).some(([n, s]) => lc(n) === value && s.level === 'expertise');
  if (kind === 'tool') return sheet.proficiencies.tool.some(t => lc(t.value) === value);
  if (kind === 'language') return sheet.proficiencies.language.some(t => lc(t.value) === value);
  if (kind === 'save') return sheet.saves[value as keyof typeof sheet.saves]?.level === 'proficient';
  // Feats / optional features / class options the character already has through a fixed grant (a background's feat).
  return sheet.features.some(f => lc(f.featureId) === key);
}

function baseBuild(old: Character): CharacterBuild {
  return {
    edition: old.edition ?? '5e',
    abilityBase: { ...old.abilityScores },
    species: old.race,
    lineage: old.subrace ? { name: `${old.race.name} (${old.subrace.name})`, source: old.subrace.source } : null,
    background: old.background,
    // The old model didn't record level order; the first listed class is the starting class.
    levels: old.classes.flatMap(cl => Array.from({ length: cl.level }, () => ({ classRef: cl.classRef, hpRoll: 'average' as const }))),
    decisions: {},
    equipment: [],
  };
}

/** The pick for a subclass choice: the old subclass of the class whose choice this is. */
function subclassPick(p: PendingChoice, pool: Map<string, number>): string | undefined {
  if (!p.choiceId.endsWith('#subclass')) return undefined;
  for (const o of p.options) {
    for (const k of pool.keys()) {
      if (k.startsWith('subclass@') && k.endsWith(`:${lc(o.id)}`) && p.choiceId.includes(`class:${k.slice('subclass@'.length, k.lastIndexOf(':'))}`)) return o.id;
    }
  }
  return undefined;
}

export function migrateCharacter(old: Character, content: ContentIndex, now = new Date()): MigrationResult {
  let build = baseBuild(old);
  const pool = oldPickPool(old);
  const tried = new Set<string>();

  // Answer pending choices from the old picks until nothing more can be inferred.
  for (let round = 0; round < 60; round++) {
    const { sheet, pending } = derive(build, content);
    const p = pending.find(x => !tried.has(x.choiceId));
    if (!p) break;
    tried.add(p.choiceId);

    const sub = subclassPick(p, pool);
    if (sub) { build = setDecision(build, p.choiceId, [sub]); continue; }

    const picks: string[] = [];
    for (const o of p.options) {
      if (picks.length >= p.remaining) break;
      const hit = optionKeys(o).find(k => (pool.get(k) ?? 0) > 0 && !alreadyHas(sheet, k));
      if (!hit) continue;
      pool.set(hit, pool.get(hit)! - 1);
      picks.push(o.id);
    }
    if (picks.length) build = setDecision(build, p.choiceId, [...(build.decisions[p.choiceId] ?? []), ...picks]);
  }

  // Back-solve base scores: the old scores already include every bonus the engine now applies.
  const draft = derive(build, content).sheet;
  const abilityBase = Object.fromEntries(ABILITIES.map(a => {
    const bonus = draft.abilities[a].value - build.abilityBase[a];
    return [a, Math.max(1, Math.min(30, old.abilityScores[a] - bonus))];
  })) as AbilityScoreSet;
  build = { ...build, abilityBase };

  // Rolled HP: keep the old maximum by recording the difference as a labelled adjustment.
  const record0: CharacterRecord = {
    schema: 2, id: crypto.randomUUID?.() ?? `${old.id}-v2`, name: old.name, build, play: emptyPlayState(),
    inventory: old.inventory ?? [], customItems: old.customItems ?? [],
    learnedSpells: (old.knownSpells ?? []).filter(s => !s.grantedBy), masteredWeapons: old.masteredWeapons ?? [],
    alignment: old.alignment ?? null, personality: old.personality, appearance: old.appearance, notes: old.notes ?? '',
    dashboard: old.dashboard, ...(old.hiddenFeatures ? { hiddenFeatures: old.hiddenFeatures } : {}),
  };
  let result = derive(toEngineBuild(record0), content);
  const hpDiff = old.hp.max - result.sheet.hpMax.value;
  if (hpDiff !== 0) {
    const effect: Effect = { kind: 'modifier', target: 'hpMax', value: hpDiff };
    record0.build = { ...record0.build, overrides: [...(record0.build.overrides ?? []), { label: 'Rolled HP (migrated)', effect }] };
    result = derive(toEngineBuild(record0), content);
  }

  // Table state: used = old max − old current, matched by resource id (slots by level).
  const resourcesUsed: Record<string, number> = {};
  const slotsUsed = Array(9).fill(0) as number[];
  let pactSlotsUsed = 0;
  for (const r of old.resources ?? []) {
    const spent = Math.max(0, r.max - r.current);
    const slot = /^slot-(\d)$/.exec(r.id);
    if (slot) slotsUsed[Number(slot[1]) - 1] = spent;
    else if (r.id === 'pact') pactSlotsUsed = spent;
    else if (result.sheet.resources.some(x => x.id === r.id)) resourcesUsed[r.id] = spent;
  }
  record0.play = {
    ...emptyPlayState(),
    hpCurrent: old.hp.current, hpTemp: old.hp.temp ?? 0,
    ...(old.hp.maxModifier ? { maxHpModifier: old.hp.maxModifier } : {}),
    ...(old.hp.maxModifierNote ? { maxHpModifierNote: old.hp.maxModifierNote } : {}),
    hitDiceSpent: old.hitDiceSpent ?? 0, resourcesUsed, slotsUsed, pactSlotsUsed,
    conditions: old.conditions ?? [], concentration: old.concentration ?? null,
    deathSaves: old.deathSaves ?? { successes: 0, failures: 0 },
    preparedSpells: old.preparedSpells ?? [],
    currency: old.currency ?? { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
  };

  // Notes.
  const notes: string[] = [];
  const abilityChoicesOpen = result.pending.some(p =>
    /#(ability|asi)/.test(p.choiceId) || p.options.some(o => (o.effects ?? []).some(e => e.kind === 'abilityScore')));
  if (abilityChoicesOpen) {
    notes.push('Ability score increases could not be matched to their sources. Your current scores were kept as the base — '
      + 'after choosing them, re-enter your base scores (before bonuses).');
  }
  for (const p of result.pending) notes.push(`Choose: ${p.prompt} (${p.remaining} left)`);
  const leftovers = [...pool].filter(([k, n]) => n > 0 && /^(feat|optional|classfeature):/.test(k) && !alreadyHas(result.sheet, k)).map(([k]) => k.split(':').slice(1).join(':'));
  if (leftovers.length) notes.push(`Old picks not placed anywhere: ${leftovers.join(', ')}`);
  if (hpDiff !== 0) notes.push(`Max HP differs from the average by ${hpDiff > 0 ? '+' : ''}${hpDiff}; kept as "Rolled HP (migrated)".`);
  if (old.classes.length > 1) notes.push(`Multiclass order assumed: ${old.classes.map(c => c.classRef.name).join(' → ')} (the first class gives saving throws).`);

  record0.migratedFrom = { id: old.id, at: now.toISOString(), notes };
  return { record: record0, notes, pending: result.pending };
}

