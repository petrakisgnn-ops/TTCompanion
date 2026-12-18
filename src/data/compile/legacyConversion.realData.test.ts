/** Bulk conversion of classic characters (startup + JSON import), against the real compiled content. */
import { describe, expect, it, vi } from 'vitest';
import { compileContent } from './index';
import { loadAllRaw } from './__fixtures__/rawData';
import type { Character } from '../../domain/character/types';

const raw = loadAllRaw();
const compiled = { '5.5e': compileContent(raw, '5.5e'), '5e': compileContent(raw, '5e') };
vi.mock('../db', () => ({ db: {} }));
vi.mock('../content/loadContent', () => ({ loadEngineContent: (e: '5e' | '5.5e') => Promise.resolve(compiled[e]) }));

const { convertCharacters } = await import('../../features/character/engine/legacyConversionRules');

/** A minimal classic save, as an old version of the app wrote it (many later fields missing). */
function oldSave(over: Partial<Character>): Character {
  return {
    id: 'c1', name: 'Old', classes: [{ classRef: { name: 'Fighter', source: 'PHB' }, level: 3, subclass: null }],
    race: { name: 'Human', source: 'PHB' }, subrace: null, background: { name: 'Soldier', source: 'PHB' },
    abilityScores: { str: 15, dex: 14, con: 13, int: 10, wis: 12, cha: 8 }, hp: { max: 28, current: 20, temp: 0 },
    proficiencies: { skills: ['Athletics'], saves: ['str', 'con'], weapons: [], armor: [], tools: [], languages: ['Common'] },
    inventory: [], dashboard: { widgets: [] }, notes: '',
    ...over,
  } as Character;
}

describe('convertCharacters', () => {
  it('converts old saves, keeps their ids and fills missing fields', async () => {
    const report = await convertCharacters([oldSave({}), oldSave({ id: 'c2', name: 'Newer', edition: '5.5e' })], []);
    expect(report.failed).toEqual([]);
    expect(report.converted.map(r => r.id)).toEqual(['c1', 'c2']);
    const [a, b] = report.converted;
    expect(a.build.edition).toBe('5e');
    expect(a.migratedFrom?.id).toBe('c1');
    // 2024 save pointing at the 2014 class is repointed to the reprint.
    expect(b.build.levels[0].classRef.source).toBe('XPHB');
  });

  it('is idempotent: already-converted characters are skipped', async () => {
    const first = await convertCharacters([oldSave({})], []);
    const again = await convertCharacters([oldSave({}), oldSave({ id: 'c3' })], first.converted);
    expect(again.converted.map(r => r.id)).toEqual(['c3']);
  });
});
