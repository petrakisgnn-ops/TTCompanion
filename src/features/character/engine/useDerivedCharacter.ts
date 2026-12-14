import { useMemo } from 'react';
import type { DeriveResult } from '../../../domain/engine';
import { deriveRecord } from '../../../domain/character/deriveRecord';
import type { CharacterRecord } from '../../../domain/character/record';
import { viewPlay } from '../../../domain/character/play';
import { useCharacterRecordStore } from '../../../stores/characterRecordStore';
import { useEngineContent } from './useEngineContent';

export interface DerivedCharacter {
  record: CharacterRecord | undefined;
  /** null while content is loading (or the record doesn't exist). */
  derived: DeriveResult | null;
  /** Table state clamped to the current maximums — what widgets display. */
  view: ReturnType<typeof viewPlay> | null;
  loading: boolean;
  error: string | null;
}

/**
 * The one hook the sheet, widgets and wizard read from. `derive` is pure and cheap, and
 * `useMemo` reruns it only when the record's build/inventory or the content changes — table-state
 * changes (HP, slots) only recompute the clamped view.
 */
export function useDerivedCharacter(id: string | undefined): DerivedCharacter {
  const record = useCharacterRecordStore(s => s.records.find(r => r.id === id));
  const { compiled, error } = useEngineContent(record?.build.edition ?? '5.5e');

  const derived = useMemo(
    () => (record && compiled ? deriveRecord(record, compiled.content) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recompute only when inputs to the rules change, not on HP ticks
    [record?.build, record?.inventory, record?.customItems, compiled],
  );
  const view = useMemo(() => (record && derived ? viewPlay(record.play, derived.sheet) : null), [record, derived]);

  return { record, derived, view, loading: !!record && !compiled && !error, error };
}
