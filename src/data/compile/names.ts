/** Raw 5etools keys → the display names the engine and UI use. Reuses the app's existing name tables. */
import type { RefId } from '../../domain/reference/types';
import type { Ability } from '../../domain/engine';
import { ALL_LANGUAGES } from '../../domain/rules/languages';
import { ALL_TOOLS } from '../../domain/rules/tools';
import { skillDisplayName } from '../../domain/rules/skillGrants';

export const titleCase = (s: string): string => s.replace(/\b\w/g, c => c.toUpperCase());

const ABILITY_SET = new Set(['str', 'dex', 'con', 'int', 'wis', 'cha']);
export const isAbility = (k: string): k is Ability => ABILITY_SET.has(k);

export const skillName = (key: string): string => skillDisplayName(key);

const squash = (s: string) => s.toLowerCase().replace(/[\s'’]/g, '');
const LANGUAGE_BY_KEY = new Map(ALL_LANGUAGES.map(l => [squash(l), l]));
const TOOL_BY_KEY = new Map(ALL_TOOLS.map(t => [squash(t), t]));

export const languageName = (key: string): string => LANGUAGE_BY_KEY.get(squash(key)) ?? titleCase(key);
export const toolName = (key: string): string => TOOL_BY_KEY.get(squash(key)) ?? titleCase(key);

/** "longsword|phb" → "Longsword". */
export const weaponName = (key: string): string => titleCase(key.split('|')[0]);

const ARMOR: Record<string, string> = { light: 'Light armor', medium: 'Medium armor', heavy: 'Heavy armor', shield: 'Shields' };
export const armorName = (key: string): string => ARMOR[key] ?? titleCase(key);

/**
 * "dancing lights|xphb#c" → { name: 'dancing lights', source: 'XPHB' }. Names stay lowercase:
 * refKey() is case-insensitive, and the UI resolves the canonical name from the spell record.
 */
export function spellRef(raw: string, defaultSource: string): RefId {
  const [nameAndSource] = raw.split('#');
  const [name, source] = nameAndSource.split('|');
  return { name: name.trim(), source: (source ?? defaultSource).toUpperCase() };
}

/**
 * 5etools refs like "alert|xphb" → RefId (source defaults to PHB, the 5etools convention).
 * A "; variant" suffix ("magic initiate; cleric|xphb" = Magic Initiate, Cleric list) names the
 * same feat — the variant is left for the player to pick, so it's dropped from the ref.
 */
export function tagRef(raw: string, defaultSource = 'PHB'): RefId {
  const [nameWithVariant, source] = raw.split('|');
  const name = nameWithVariant.split(';')[0].trim();
  return { name: titleCase(name), source: (source ?? defaultSource).toUpperCase() };
}
