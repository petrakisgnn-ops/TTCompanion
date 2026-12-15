/**
 * Acceptance tests: 48 characters (one per 2024 Player's Handbook subclass) built from web-sourced
 * rules by tools/truth-oracle are rebuilt in the companion — created at level 1, levelled up one
 * level at a time answering each choice, gear added, equipped and attuned — and every number on
 * the derived sheet must match the truth.
 *
 * KNOWN_GAPS lists reviewed mismatches that are accepted for now (with the reason); anything else
 * fails the test. Remove an entry when the app is fixed.
 */
import { describe, expect, it } from 'vitest';
import { compileContent } from '../../data/compile';
import { loadAllRaw } from '../../data/compile/__fixtures__/rawData';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KNOWN_GAPS } from './knownGaps';
import { TruthDriver, type TruthCharacter } from './truthDriver';

const content = compileContent(loadAllRaw(), '5.5e').content;
const characters = (JSON.parse(readFileSync(join(process.cwd(), 'src/test/truth/characters.json'), 'utf8')) as { characters: TruthCharacter[] }).characters;

const isKnownGap = (id: string, mismatch: string) =>
  KNOWN_GAPS.some(g => g.ids.includes(id) && g.field.test(mismatch.split(':')[0]));

describe('2024 subclasses match the web-sourced truth', () => {
  it('every known gap still applies (delete entries for fixed bugs)', async () => {
    const stale: string[] = [];
    for (const gap of KNOWN_GAPS) {
      for (const id of gap.ids) {
        const c = characters.find(x => x.id === id);
        if (!c) { stale.push(`${gap.key}: no character ${id}`); continue; }
        const r = await new TruthDriver(c, content).run();
        const items = [...r.mismatches.map(m => m.split(':')[0]), ...r.unused.map(u => `decision ${u}`)];
        if (!items.some(f => gap.field.test(f))) stale.push(`${gap.key}: ${id} now matches`);
      }
    }
    expect(stale).toEqual([]);
  });

  it.each(characters.map(c => [`${c.id} (level ${c.level})`, c] as const))('%s', async (_name, c) => {
    const result = await new TruthDriver(c, content).run();
    if (process.env.TRUTH_LOG) {
      console.log('TRUTH|' + JSON.stringify({ id: c.id, mismatches: result.mismatches, unused: result.unused,
        unanswered: result.unanswered.map(p => `${p.origin.ref.name}: ${p.prompt}`) }));
    }
    const report = [
      ...result.mismatches.filter(m => !isKnownGap(c.id, m)).map(m => `✗ ${m}`),
      ...result.unused.filter(u => !isKnownGap(c.id, `decision ${u}`)).map(u => `? the companion never asked for the truth decision "${u}"`),
    ];
    expect(report, `${c.id} — level ${c.level} ${c.species.name} ${c.background.name}`).toEqual([]);
  });
});
