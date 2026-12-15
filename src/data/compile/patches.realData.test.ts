/** Every hand-written patch must land on a feature the compiler actually produces (a typo'd id would silently do nothing). */
import { expect, it } from 'vitest';
import { compileContent } from './index';
import { loadAllRaw } from './__fixtures__/rawData';
import { PATCHES } from './patches';

it('every patch targets an existing feature', () => {
  const ids = new Set(compileContent(loadAllRaw(), '5.5e').features.map(f => f.id));
  expect(Object.keys(PATCHES).filter(id => !ids.has(id))).toEqual([]);
});
