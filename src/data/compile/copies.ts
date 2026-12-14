import { isRaw, type Raw } from './piece';

/**
 * Resolves 5etools `_copy` records: the copy starts from its base record and its own fields win.
 * `_mod` (text edits to `entries`) is not applied — entries are display-only here and the copy's
 * mechanics are what matter. Chains (copy of a copy) are followed; unknown bases keep the record as is.
 */
export function resolveCopies<T extends Raw>(records: T[], keyOf: (r: Raw) => string): T[] {
  const byKey = new Map(records.map(r => [keyOf(r), r]));
  const resolve = (r: T, depth: number): T => {
    if (!isRaw(r._copy) || depth > 5) return r;
    const base = byKey.get(keyOf(r._copy));
    if (!base) return r;
    const merged: Raw = { ...resolve(base, depth + 1), ...r, _resolvedFrom: keyOf(r._copy) };
    delete merged._copy;
    return merged as T;
  };
  return records.map(r => resolve(r, 0));
}
