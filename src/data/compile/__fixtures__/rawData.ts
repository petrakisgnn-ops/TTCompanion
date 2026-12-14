/** Loads the real reference data from public/data for compiler tests (Node only). */
import { readFileSync } from 'fs';
import { resolve } from 'path';
import type { SpellSourcesJson } from '../../../domain/rules/classSpellList';
import type { SpellSummary } from '../spellIndex';
import type { ClassJson } from '../../../domain/reference/classFeatures';
import type { RawContent } from '../index';

const DATA = resolve(__dirname, '../../../../public/data');

function readJson<T>(rel: string): T {
  let raw = readFileSync(resolve(DATA, rel), 'utf8');
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1); // some dump files carry a BOM
  return JSON.parse(raw) as T;
}

type Raw = Record<string, unknown>;
let cached: { race: Raw[]; subrace: Raw[]; background: Raw[]; feat: Raw[] } | null = null;

export function loadOriginData() {
  if (!cached) {
    const races = readJson<{ race: Raw[]; subrace: Raw[] }>('races.json');
    cached = {
      race: races.race,
      subrace: races.subrace,
      background: readJson<{ background: Raw[] }>('backgrounds.json').background,
      feat: readJson<{ feat: Raw[] }>('feats.json').feat,
    };
  }
  return cached;
}

let spellCache: { spells: SpellSummary[]; sources: SpellSourcesJson } | null = null;

export function loadSpellData() {
  if (!spellCache) {
    const index = readJson<Record<string, string>>('spells/index.json');
    const spells = Object.values(index).flatMap(file => readJson<{ spell?: SpellSummary[] }>(`spells/${file}`).spell ?? []);
    spellCache = { spells, sources: readJson<SpellSourcesJson>('spells/sources.json') };
  }
  return spellCache;
}


let allCache: RawContent | null = null;

/** Every raw file the compiler needs, from public/data. */
export function loadAllRaw(): RawContent {
  if (!allCache) {
    const origins = loadOriginData();
    const { spells, sources } = loadSpellData();
    const classIndex = readJson<Record<string, string>>('class/index.json');
    allCache = {
      races: { race: origins.race, subrace: origins.subrace },
      backgrounds: origins.background,
      feats: origins.feat,
      classFiles: Object.values(classIndex).map(f => readJson<ClassJson>(`class/${f}`)),
      optionalFeatures: readJson<{ optionalfeature: Raw[] }>('optionalfeatures.json').optionalfeature,
      items: [readJson<{ baseitem: Raw[] }>('items-base.json').baseitem, readJson<{ item: Raw[] }>('items.json').item],
      spells,
      spellSources: sources,
    };
  }
  return allCache;
}
