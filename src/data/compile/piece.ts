import type { ChoiceDef, Effect, FeatureId } from '../../domain/engine';

/** What one raw grant block compiles to. Merged into a feature by the entity compilers. */
export interface Piece {
  effects: Effect[];
  choices: ChoiceDef[];
  grants: FeatureId[];
  /** Raw shapes we recognised but can't express yet — listed in the coverage report. */
  unsupported: string[];
}

export const emptyPiece = (): Piece => ({ effects: [], choices: [], grants: [], unsupported: [] });

export function mergePieces(...pieces: Piece[]): Piece {
  return {
    effects: pieces.flatMap(p => p.effects),
    choices: pieces.flatMap(p => p.choices),
    grants: pieces.flatMap(p => p.grants),
    unsupported: pieces.flatMap(p => p.unsupported),
  };
}

/** Hands out choice ids unique within one feature ("skill", "skill2", …). */
export class ChoiceIds {
  private used = new Map<string, number>();
  next(base: string): string {
    const n = (this.used.get(base) ?? 0) + 1;
    this.used.set(base, n);
    return n === 1 ? base : `${base}${n}`;
  }
}

export type Raw = Record<string, unknown>;
export const isRaw = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
export const asNumber = (v: unknown, fallback: number): number => (typeof v === 'number' ? v : fallback);
/** A raw value as a string ('' when it isn't one) — avoids "[object Object]" in ids and messages. */
export const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
export const asStrings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
