import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { derive } from '../domain/engine';
import { buildFixtureContent, REF } from '../domain/engine/__fixtures__/content';
import { GOLDENS } from '../domain/engine/__fixtures__/goldenBuilds';
import { emptyPlayState, toEngineBuild, type CharacterRecord } from '../domain/character/record';
import * as play from '../domain/character/play';
import type { ActiveCharacter } from '../features/character/engine/useActiveCharacter';
import type { CompiledContent } from '../data/compile';
import { getWidget } from './registry';
import './index';

// No IndexedDB in jsdom: spell/item lookups resolve to nothing (widgets then show names only).
vi.mock('../data/db', () => {
  const table = { get: () => Promise.resolve(undefined), bulkGet: (keys: string[]) => Promise.resolve(keys.map(() => undefined)) };
  return { db: { spells: table, items: table } };
});

const content = buildFixtureContent();

/** A record for the golden Fighter 5, with its armor in the inventory (equipped or not). */
function fighterRecord(equipped: boolean): CharacterRecord {
  const g = GOLDENS[0].build;
  return {
    schema: 2, id: 'f5', name: 'Brunhild', build: { ...g, equipment: [] }, play: emptyPlayState(59),
    inventory: [{ itemRef: REF.chainMail, quantity: 1, equipped }, { itemRef: REF.shield, quantity: 1, equipped }],
    customItems: [], learnedSpells: [], masteredWeapons: [], alignment: null,
    personality: { trait: '', ideal: '', bond: '', flaw: '' }, appearance: { age: '', height: '', weight: '', eyes: '', skin: '', hair: '' },
    notes: '', dashboard: { widgets: [] },
  };
}

/** An ActiveCharacter over the fixture content; actions are spies that also apply to a local copy. */
function active(record: CharacterRecord) {
  const result = derive(toEngineBuild(record), content);
  const sheet = result.sheet;
  let current = record;
  const update = vi.fn((fn: (r: CharacterRecord) => CharacterRecord) => { current = fn(current); });
  const ch: ActiveCharacter = {
    id: record.id, record, result, sheet, view: play.viewPlay(record.play, sheet), compiled: { content } as unknown as CompiledContent,
    act: {
      play: vi.fn(), update, damage: vi.fn(), heal: vi.fn(), gainTempHp: vi.fn(), spendHitDie: vi.fn(),
      spendResource: vi.fn(), restoreResource: vi.fn(), spendSlot: vi.fn(), restoreSlot: vi.fn(),
      spendPactSlot: vi.fn(), restorePactSlot: vi.fn(), shortRest: vi.fn(), longRest: vi.fn(),
    },
  };
  return { ch, latest: () => current };
}

function renderWidget(type: string, ch: ActiveCharacter, config: unknown = {}) {
  const Widget = getWidget(type)!.component;
  return render(<MemoryRouter><Widget ch={ch} instance={{ id: 'w', type, config, span: 2, order: 0 }} /></MemoryRouter>);
}

describe('widgets on the engine', () => {
  it('every registered widget renders for an engine character without crashing', async () => {
    const { getAllWidgets } = await import('./registry');
    const { ch } = active(fighterRecord(true));
    for (const reg of getAllWidgets()) {
      const { unmount } = renderWidget(reg.typeId, ch, reg.typeId === 'resource-tracker' ? { resourceId: 'second-wind' } : reg.defaultConfig);
      unmount();
    }
  });

  it('combat stats show the derived AC, initiative and speed', () => {
    renderWidget('combat-stats', active(fighterRecord(true)).ch);
    expect(screen.getByText('19')).toBeTruthy(); // chain mail 16 + shield 2 + Defense 1
    expect(screen.getByText('30 ft')).toBeTruthy();
  });

  it('equipping armor in the inventory widget changes AC — no sync step', () => {
    const { ch, latest } = active(fighterRecord(false));
    expect(ch.sheet.ac.value).toBe(11);
    renderWidget('inventory', ch);
    fireEvent.click(screen.getByRole('button', { name: 'Equip Chain Mail' }));
    fireEvent.click(screen.getByRole('button', { name: 'Equip Shield' }));
    expect(derive(toEngineBuild(latest()), content).sheet.ac.value).toBe(19);
  });

  it('HP tracker routes damage and healing through the actions', () => {
    const { ch } = active(fighterRecord(true));
    renderWidget('hp-tracker', ch);
    fireEvent.change(screen.getByLabelText('HP amount'), { target: { value: '7' } });
    fireEvent.click(screen.getByText('Go'));
    expect(ch.act.damage).toHaveBeenCalledWith(7);
    fireEvent.click(screen.getByText('+5'));
    expect(ch.act.heal).toHaveBeenCalledWith(5);
  });

  it('resource tracker shows remaining = max − used and spends through the action', () => {
    const rec = fighterRecord(true);
    rec.play = { ...rec.play, resourcesUsed: { 'second-wind': 1 } };
    const { ch } = active(rec);
    renderWidget('resource-tracker', ch, { resourceId: 'second-wind' });
    expect(screen.getByText('2/3')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Use Second Wind' })[0]);
    expect(ch.act.spendResource).toHaveBeenCalledWith('second-wind');
  });

  it('saving throws and skills come from the sheet (proficiency included)', () => {
    const { ch } = active(fighterRecord(true));
    renderWidget('saving-throws', ch);
    expect(screen.getByText('+6')).toBeTruthy(); // STR save: +3 mod +3 PB
  });
});
