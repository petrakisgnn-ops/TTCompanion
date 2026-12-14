import { refKey, type RefId } from '../../domain/reference/types';
import type { OriginKind } from '../../domain/engine';

/**
 * Stable feature ids for compiled content. Decisions are keyed by these, so they must never
 * depend on array order in the data — only on name + source.
 *
 *   root:      "<kind>:<name|source>"            e.g. "feat:alert|xphb", "species:dwarf|xphb"
 *   grant key: "<root>#<key>"                    e.g. "background:soldier|xphb#ability"
 *   variant:   "<root>#<key>~<n>"                one per alternative of a multi-option block
 */
export const rootId = (kind: OriginKind, ref: RefId): string => `${kind}:${refKey(ref)}`;
export const featFeatureId = (ref: RefId): string => rootId('feat', ref);

/** Lineage refs are made unique by including the parent species: "Dwarf (Hill)" | PHB. */
export const lineageRef = (subraceName: string, raceName: string, subraceSource: string): RefId =>
  ({ name: `${raceName} (${subraceName})`, source: subraceSource });

const FEAT_CATEGORY: Record<string, string> = {
  O: 'Origin', G: 'General', FS: 'Fighting Style', 'FS:P': 'Fighting Style', 'FS:R': 'Fighting Style', EB: 'Epic Boon',
};
export const featCategoryLabel = (code: string): string => FEAT_CATEGORY[code] ?? code;
