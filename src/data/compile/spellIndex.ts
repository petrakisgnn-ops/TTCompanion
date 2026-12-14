import type { RefId } from '../../domain/reference/types';
import type { SpellSourcesJson } from '../../domain/rules/classSpellList';
import { matchesEdition, type Edition } from '../../domain/rules/edition';
import { parseSpellChoiceQuery } from '../../domain/rules/spellChoiceQuery';

export interface SpellSummary {
  name: string;
  source: string;
  level: number;
  school: string;
  reprintedAs?: unknown;
}

/**
 * Builds the `spellsMatching` function the ContentIndex needs for `{ query: 'spell' }` choices.
 * Class membership comes from spells/sources.json (base `class` lists only, like classSpellList).
 * Reprinted spells are filtered per edition, so a 2024 character sees Fire Bolt|XPHB, not both.
 */
export function createSpellMatcher(spells: SpellSummary[], sources: SpellSourcesJson, edition: Edition) {
  const classesOf = new Map<string, Set<string>>();
  for (const [book, byName] of Object.entries(sources)) {
    for (const [name, entry] of Object.entries(byName)) {
      classesOf.set(`${name}|${book}`.toLowerCase(), new Set((entry.class ?? []).map(c => c.name.toLowerCase())));
    }
  }
  const visible = spells.filter(s => matchesEdition(s.source, s.reprintedAs, edition));
  const cache = new Map<string, { ref: RefId; label: string; level: number }[]>();

  return (filter: string): { ref: RefId; label: string; level: number }[] => {
    const hit = cache.get(filter);
    if (hit) return hit;
    const q = parseSpellChoiceQuery(filter);
    const out = !q ? [] : visible
      .filter(s => q.levels.includes(s.level))
      .filter(s => !q.schoolFilter || q.schoolFilter.includes(s.school))
      .filter(s => {
        if (!q.classFilter) return true;
        const cls = classesOf.get(`${s.name}|${s.source}`.toLowerCase());
        return !!cls && q.classFilter.some(c => cls.has(c.toLowerCase()));
      })
      .map(s => ({ ref: { name: s.name, source: s.source }, label: s.name, level: s.level }))
      .sort((a, b) => a.label.localeCompare(b.label));
    cache.set(filter, out);
    return out;
  };
}
