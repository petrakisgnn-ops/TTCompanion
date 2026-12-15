/**
 * Content compiler: raw 5etools JSON → engine Features. The ONLY code that reads raw grant shapes.
 * Pure (no fetch / Dexie): callers pass parsed JSON in. See plan-rules-engine.md §4.
 */
import { createInMemoryContent, type ContentIndex, type Feature } from '../../domain/engine';
import type { SpellSourcesJson } from '../../domain/rules/classSpellList';
import type { Edition } from '../../domain/rules/edition';
import type { ClassJson } from '../../domain/reference/classFeatures';
import { compileClasses, type CompiledClasses } from './compileClasses';
import { compileOrigins, type CompiledOrigins, type CompileReport } from './compileOrigins';
import { CompileSink } from './entity';
import { compileArmorIndex, compileItemEffects } from './items';
import type { Raw } from './piece';
import { createSpellMatcher, type SpellSummary } from './spellIndex';

export { compileOrigins } from './compileOrigins';
export type { CompiledOrigins, CompileReport, CoverageItem } from './compileOrigins';
export { compileClasses } from './compileClasses';
export type { CompiledClasses } from './compileClasses';
export { compileArmorIndex } from './items';
export { catalogFor } from './catalog';
export type { Catalog } from './catalog';
export { createSpellMatcher } from './spellIndex';
export type { SpellSummary } from './spellIndex';
export { rootId, featFeatureId, lineageRef } from './ids';
export { PATCHES } from './patches';

export interface RawContent {
  races: { race: Raw[]; subrace: Raw[] };
  backgrounds: Raw[];
  feats: Raw[];
  classFiles: ClassJson[];
  optionalFeatures: Raw[];
  items: Raw[][];
  spells: SpellSummary[];
  spellSources: SpellSourcesJson;
}

export interface CompiledContent {
  content: ContentIndex;
  /** Spells matching a 5etools filter ("level=1|class=Wizard"), for spell pickers. */
  spellsMatching: ReturnType<typeof createSpellMatcher>;
  origins: CompiledOrigins;
  classes: CompiledClasses;
  /** Every compiled feature (for tests and tooling; the engine reads them through `content`). */
  features: Feature[];
  report: CompileReport;
}

/** Everything in one go: compile all content and wrap it as the engine's ContentIndex for one edition's spell lists. */
export function compileContent(raw: RawContent, edition: Edition): CompiledContent {
  const sink = new CompileSink();
  const origins = compileOrigins({ race: raw.races.race, subrace: raw.races.subrace, background: raw.backgrounds, feat: raw.feats }, sink);
  const classes = compileClasses({ classFiles: raw.classFiles, optionalFeatures: raw.optionalFeatures as never }, sink);
  const spellsMatching = createSpellMatcher(raw.spells, raw.spellSources, edition);
  const content = createInMemoryContent({
    classes: classes.classes,
    features: sink.features,
    armor: compileArmorIndex(...raw.items),
    items: compileItemEffects(...raw.items),
    featCategories: origins.featCategories,
    spellsMatching,
  });
  return {
    content, spellsMatching, origins, classes, features: sink.features,
    report: { ...origins.report, unsupported: sink.unsupported, descriptionOnly: sink.descriptionOnly, patched: sink.patched },
  };
}
