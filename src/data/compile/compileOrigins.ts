/**
 * 5etools races / subraces / backgrounds / feats → engine Features (see entity.ts for the
 * per-record shape: a root plus one sub-feature per grant key).
 */
import type { RefId } from '../../domain/reference/types';
import type { Feature } from '../../domain/engine';
import { resolveCopies } from './copies';
import { CompileSink, compileEntity, type CoverageItem } from './entity';
import { featCategoryLabel, lineageRef, rootId } from './ids';
import { isRaw, str, type Raw } from './piece';

export type { CoverageItem } from './entity';

export interface CompileReport {
  entities: number;
  unsupported: CoverageItem[];
  /** Roots with nothing mechanical at all — candidates for patches. */
  descriptionOnly: string[];
  patched: string[];
}

export interface CompiledOrigins {
  features: Feature[];
  featCategories: Record<string, string[]>;
  /** For pickers: which lineages belong to which species. */
  lineages: { lineage: RefId; species: RefId }[];
  /** For pickers: every species / background with its reprint info (edition filtering). */
  catalog: { kind: 'species' | 'background'; ref: RefId; reprintedAs?: unknown }[];
  report: CompileReport;
}

interface RawSources {
  race: Raw[];
  subrace: Raw[];
  background: Raw[];
  feat: Raw[];
}

export function compileOrigins(raw: RawSources, sink = new CompileSink()): CompiledOrigins {
  const featCategories: Record<string, string[]> = {};
  const lineages: CompiledOrigins['lineages'] = [];
  const catalog: CompiledOrigins['catalog'] = [];

  const key = (r: Raw) => `${str(r.name)}|${str(r.source)}`.toLowerCase();
  const races = resolveCopies(raw.race, key);
  const subraceKey = (r: Raw) => `${str(r.name)}|${str(r.source)}|${str(r.raceName)}|${str(r.raceSource)}`.toLowerCase();
  const subraces = resolveCopies(raw.subrace, subraceKey);
  const backgrounds = resolveCopies(raw.background, key);
  const start = sink.features.length;

  // ── Species (+ the Human|PHB quirk: its +1-to-all lives on an unnamed "linking" subrace) ──
  const linkedAbility = new Map<string, unknown>();
  for (const s of subraces) {
    if (!s.name && s.ability) linkedAbility.set(`${str(s.raceName)}|${str(s.raceSource)}`.toLowerCase(), s.ability);
  }
  for (const r of races) {
    const ref = { name: str(r.name), source: str(r.source) };
    const linked = r.ability === undefined ? linkedAbility.get(key(r)) : undefined;
    compileEntity(sink, 'species', ref, ref.name, linked ? { ...r, ability: linked } : r);
    catalog.push({ kind: 'species', ref, reprintedAs: r.reprintedAs });
  }

  // ── Lineages (subraces) ──
  for (const s of subraces) {
    if (!s.name) continue;
    const parentKey = `${str(s.raceName)}|${str(s.raceSource)}`.toLowerCase();
    const parent = races.find(r => key(r) === parentKey);
    if (!parent) continue;
    const species = { name: str(parent.name), source: str(parent.source) };
    const ref = lineageRef(str(s.name), species.name, str(s.source));
    const speciesRoot = rootId('species', species);
    const overwrite = isRaw(s.overwrite) ? Object.keys(s.overwrite) : [];
    // A lineage replaces what it overwrites; the linked Human ability is replaced by ANY named lineage.
    const replaced = new Set(overwrite);
    if (linkedAbility.has(parentKey)) replaced.add('ability');
    // A lineage's own speed / darkvision supersede the species' (Wood Elf 35 ft over Elf 30 ft).
    if (s.speed !== undefined) replaced.add('speed');
    if (s.darkvision !== undefined) replaced.add('senses-innate');
    compileEntity(sink, 'lineage', ref, ref.name, s, { extra: { replaces: [...replaced].map(k => `${speciesRoot}#${k}`) } });
    lineages.push({ lineage: ref, species });
  }

  for (const b of backgrounds) {
    compileEntity(sink, 'background', { name: str(b.name), source: str(b.source) }, str(b.name), b);
    catalog.push({ kind: 'background', ref: { name: str(b.name), source: str(b.source) }, reprintedAs: b.reprintedAs });
  }

  for (const f of raw.feat) {
    const ref = { name: str(f.name), source: str(f.source) };
    const root = compileEntity(sink, 'feat', ref, ref.name, f);
    // 2014 feats have no category: valid wherever "any feat" is.
    featCategories[root.id] = typeof f.category === 'string' ? [featCategoryLabel(f.category)] : ['Any'];
  }

  return {
    features: sink.features.slice(start),
    featCategories,
    lineages,
    catalog,
    report: {
      entities: races.length + subraces.length + backgrounds.length + raw.feat.length,
      unsupported: sink.unsupported, descriptionOnly: sink.descriptionOnly, patched: sink.patched,
    },
  };
}
