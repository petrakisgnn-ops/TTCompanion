import { useEffect, useMemo } from 'react';
import type { PlayerSnapshot } from '../../domain/session/types';
import { snapshotOfRecord } from '../../domain/character/projections';
import { useCharacterRecordStore } from '../../stores/characterRecordStore';
import { useActiveCharacter } from '../character/engine/useActiveCharacter';

/** The character this device brings into a lobby: the active character, or the first one. */
export function useLobbyCharacter(): { name: string; snapshot: PlayerSnapshot } | null {
  const { records, loaded, load, activeId } = useCharacterRecordStore();
  useEffect(() => { if (!loaded) void load(); }, [loaded, load]);
  const recordId = activeId ?? records[0]?.id ?? null;
  const { ch } = useActiveCharacter(recordId);
  return useMemo(() => (ch ? { name: ch.record.name, snapshot: snapshotOfRecord(ch.record, ch.sheet) } : null), [ch]);
}
