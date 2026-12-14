/**
 * Browser-side loading of the raw reference files and compiling them into the engine's content.
 * Fetched once per session (promise cache) and compiled once per edition — compile is pure and
 * takes a few hundred ms, so it isn't persisted yet.
 */
import type { ClassJson } from '../../domain/reference/classFeatures';
import type { SpellSourcesJson } from '../../domain/rules/classSpellList';
import type { Edition } from '../../domain/rules/edition';
import { compileContent, type CompiledContent, type RawContent, type SpellSummary } from '../compile';

type Raw = Record<string, unknown>;

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${path}`);
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`);
  let text = await res.text();
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // some dump files carry a BOM
  return JSON.parse(text) as T;
}

let rawPromise: Promise<RawContent> | null = null;

export function loadRawContent(): Promise<RawContent> {
  rawPromise ??= (async () => {
    const [races, backgrounds, feats, classIndex, optional, itemsBase, items, spellIndex, spellSources] = await Promise.all([
      fetchJson<{ race: Raw[]; subrace: Raw[] }>('races.json'),
      fetchJson<{ background: Raw[] }>('backgrounds.json'),
      fetchJson<{ feat: Raw[] }>('feats.json'),
      fetchJson<Record<string, string>>('class/index.json'),
      fetchJson<{ optionalfeature: Raw[] }>('optionalfeatures.json'),
      fetchJson<{ baseitem: Raw[] }>('items-base.json'),
      fetchJson<{ item: Raw[] }>('items.json'),
      fetchJson<Record<string, string>>('spells/index.json'),
      fetchJson<SpellSourcesJson>('spells/sources.json'),
    ]);
    const [classFiles, spellFiles] = await Promise.all([
      Promise.all(Object.values(classIndex).map(f => fetchJson<ClassJson>(`class/${f}`))),
      Promise.all(Object.values(spellIndex).map(f => fetchJson<{ spell?: SpellSummary[] }>(`spells/${f}`))),
    ]);
    return {
      races, backgrounds: backgrounds.background, feats: feats.feat, classFiles,
      optionalFeatures: optional.optionalfeature, items: [itemsBase.baseitem, items.item],
      spells: spellFiles.flatMap(f => f.spell ?? []), spellSources,
    };
  })();
  rawPromise.catch(() => { rawPromise = null; }); // allow a retry after a network failure
  return rawPromise;
}

const compiled = new Map<Edition, Promise<CompiledContent>>();

/** The engine content for one edition (spell lists differ per edition), compiled once. */
export function loadEngineContent(edition: Edition): Promise<CompiledContent> {
  if (!compiled.has(edition)) compiled.set(edition, loadRawContent().then(raw => compileContent(raw, edition)));
  return compiled.get(edition)!;
}
