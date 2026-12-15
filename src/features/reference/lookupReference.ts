import type { Entry } from '../../domain/reference/types';
import type { RefKind } from '../../stores/referencePopupStore';

/** A reference entry from the 5etools JSON files that aren't in IndexedDB (feats, species, rules…). */
export interface JsonReference {
  name: string;
  source: string;
  entries?: Entry[];
  [k: string]: unknown;
}

/** Kind → data file and the array in it. Spells, items and creatures come from IndexedDB instead. */
const FILES: Partial<Record<RefKind, { file: string; keys: string[] }>> = {
  condition: { file: 'conditionsdiseases.json', keys: ['condition', 'status'] },
  disease: { file: 'conditionsdiseases.json', keys: ['disease'] },
  feat: { file: 'feats.json', keys: ['feat'] },
  race: { file: 'races.json', keys: ['race', 'subrace'] },
  background: { file: 'backgrounds.json', keys: ['background'] },
  optfeature: { file: 'optionalfeatures.json', keys: ['optionalfeature'] },
  skill: { file: 'skills.json', keys: ['skill'] },
  sense: { file: 'senses.json', keys: ['sense'] },
  action: { file: 'actions.json', keys: ['action'] },
  variantrule: { file: 'variantrules.json', keys: ['variantrule'] },
};

/** 5etools' default source for an untagged link of each kind. */
export const DEFAULT_SOURCE: Record<RefKind, string> = {
  spell: 'PHB', item: 'DMG', creature: 'MM', condition: 'PHB', disease: 'DMG', feat: 'PHB', race: 'PHB',
  background: 'PHB', optfeature: 'PHB', skill: 'PHB', sense: 'PHB', action: 'PHB', variantrule: 'DMG',
};

const files = new Map<string, Promise<Record<string, unknown>>>();
function loadFile(file: string): Promise<Record<string, unknown>> {
  let p = files.get(file);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}data/${file}`).then(r => r.json() as Promise<Record<string, unknown>>);
    p.catch(() => files.delete(file)); // retry on the next open after a failed fetch
    files.set(file, p);
  }
  return p;
}

/**
 * Finds a reference by name and source (case-insensitive). With no exact source match it falls
 * back to the same name from any source, preferring the 2024 printing (XPHB) — the data and the
 * person's books don't always agree on which printing a link means.
 */
export function pickReference<T extends { name?: unknown; source?: unknown }>(list: T[], name: string, source: string): T | undefined {
  const n = name.toLowerCase();
  const sameName = list.filter(x => typeof x.name === 'string' && x.name.toLowerCase() === n);
  return sameName.find(x => String(x.source).toLowerCase() === source.toLowerCase())
    ?? sameName.find(x => x.source === 'XPHB')
    ?? sameName[0];
}

export async function lookupJsonReference(kind: RefKind, name: string, source?: string): Promise<JsonReference | undefined> {
  const where = FILES[kind];
  if (!where) return undefined;
  const data = await loadFile(where.file);
  const list = where.keys.flatMap(k => (Array.isArray(data[k]) ? data[k] as JsonReference[] : []));
  return pickReference(list, name, source ?? DEFAULT_SOURCE[kind]);
}
