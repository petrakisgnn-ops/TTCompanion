import type { RefId } from '../../domain/reference/types';
import { matchesEdition, type Edition } from '../../domain/rules/edition';
import type { CompiledContent } from './index';

export interface Catalog {
  species: RefId[];
  /** species refKey → its lineages */
  lineages: Map<string, RefId[]>;
  backgrounds: RefId[];
  classes: { ref: RefId; hitDie: number }[];
  /** D&D: World of Warcraft classes built as a D&D class (2024 only): "Mage" → Wizard. */
  wowClasses: { name: string; base: RefId; specializations: string[] }[];
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
const key = (r: RefId) => `${r.name}|${r.source}`.toLowerCase();

/** What a picker offers for an edition: 2024 content plus classics that were never reprinted (see matchesEdition). */
export function catalogFor(compiled: CompiledContent, edition: Edition): Catalog {
  const visible = (ref: RefId, reprintedAs: unknown) => matchesEdition(ref.source, reprintedAs, edition);
  const species = compiled.origins.catalog.filter(c => c.kind === 'species' && visible(c.ref, c.reprintedAs)).map(c => c.ref).sort(byName);
  const shown = new Set(species.map(key));
  const lineages = new Map<string, RefId[]>();
  for (const l of compiled.origins.lineages) {
    if (!shown.has(key(l.species))) continue;
    lineages.set(key(l.species), [...(lineages.get(key(l.species)) ?? []), l.lineage].sort(byName));
  }
  return {
    species,
    lineages,
    backgrounds: compiled.origins.catalog.filter(c => c.kind === 'background' && visible(c.ref, c.reprintedAs)).map(c => c.ref).sort(byName),
    classes: compiled.classes.classList.filter(c => visible(c.ref, c.reprintedAs)).map(c => ({ ref: c.ref, hitDie: c.hitDie })).sort((a, b) => byName(a.ref, b.ref)),
    wowClasses: edition === '5.5e' ? [...compiled.classes.wowClasses].sort(byName) : [],
  };
}
