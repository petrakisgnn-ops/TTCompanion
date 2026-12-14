import { describe, expect, it } from 'vitest';
import { derive } from '../domain/engine';
import { buildFixtureContent, ID, REF } from '../domain/engine/__fixtures__/content';
import { GOLDENS } from '../domain/engine/__fixtures__/goldenBuilds';
import { newCharacterRecord } from '../domain/character/newRecord';
import { toEngineBuild, type CharacterRecord } from '../domain/character/record';
import { viewPlay } from '../domain/character/play';
import type { CharacterRecordRepository } from '../data/repositories/CharacterRecordRepository';
import { createCharacterRecordStore } from './characterRecordStore';

function memoryRepo(): CharacterRecordRepository & { saved: Map<string, CharacterRecord> } {
  const saved = new Map<string, CharacterRecord>();
  return {
    saved,
    list: () => Promise.resolve([...saved.values()]),
    get: id => Promise.resolve(saved.get(id)),
    save: r => { saved.set(r.id, structuredClone(r)); return Promise.resolve(); },
    remove: id => { saved.delete(id); return Promise.resolve(); },
  };
}

const content = buildFixtureContent();

function seed() {
  const repo = memoryRepo();
  const store = createCharacterRecordStore(repo);
  const g = GOLDENS[0].build;
  const record = newCharacterRecord({
    id: 'c1', name: 'Test', edition: g.edition, abilityBase: g.abilityBase, species: g.species, background: g.background,
    firstClass: REF.fighter, dashboard: { widgets: [] },
  });
  return { repo, store, record };
}

describe('character record store', () => {
  it('decisions are persisted and immediately reflected by derive', async () => {
    const { repo, store, record } = seed();
    await store.getState().add(record);
    await store.getState().decide('c1', ID.soldierAsi, ['str', 'str', 'con']);
    const saved = repo.saved.get('c1')!;
    expect(derive(toEngineBuild(saved), content).sheet.abilities.str.value).toBe(17);
  });

  it('removing a level keeps its decisions (reported as orphans) so re-adding restores them', async () => {
    const { store, record } = seed();
    await store.getState().add(record);
    for (let i = 0; i < 2; i++) await store.getState().addLevel('c1', { classRef: REF.fighter, hpRoll: 'average' });
    await store.getState().decide('c1', ID.fighterSubclass, [ID.subclass.champion]);
    await store.getState().removeLastLevel('c1');
    const r = store.getState().records[0];
    expect(derive(toEngineBuild(r), content).warnings.map(w => w.code)).toContain('orphanDecision');
    await store.getState().addLevel('c1', { classRef: REF.fighter, hpRoll: 'average' });
    const back = store.getState().records[0];
    expect(derive(toEngineBuild(back), content).sheet.features.map(f => f.name)).toContain('Improved Critical');
  });

  it('play actions use the derived maximums; a new character starts at full HP', async () => {
    const { store, record } = seed();
    await store.getState().add(record);
    const sheet = derive(toEngineBuild(store.getState().records[0]), content).sheet;
    expect(viewPlay(store.getState().records[0].play, sheet).hpCurrent).toBe(sheet.hpMax.value);
    await store.getState().damage('c1', sheet, 4);
    await store.getState().spendResource('c1', sheet, 'second-wind');
    let p = store.getState().records[0].play;
    expect([viewPlay(p, sheet).hpCurrent, p.resourcesUsed['second-wind']]).toEqual([sheet.hpMax.value - 4, 1]);
    await store.getState().longRest('c1', sheet);
    p = store.getState().records[0].play;
    expect([p.hpCurrent, p.resourcesUsed['second-wind'] ?? 0]).toEqual([sheet.hpMax.value, 0]);
  });
});
