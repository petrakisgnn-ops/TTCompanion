import { useEffect, useMemo } from 'react';
import type { DerivedSheet } from '../../../domain/engine';
import { deriveRecord } from '../../../domain/character/deriveRecord';
import type { CharacterRecord } from '../../../domain/character/record';
import { useCharacterRecordStore } from '../../../stores/characterRecordStore';
import { useEngineContent } from './useEngineContent';

export interface PartyMember { record: CharacterRecord; sheet: DerivedSheet }

/**
 * Every engine character with its derived sheet — for read-only party views (DM roster, encounter
 * builder). Loads the record store and both editions' content; members appear once their edition's
 * content is ready.
 */
export function useDerivedParty(): PartyMember[] {
  const { records, loaded, load } = useCharacterRecordStore();
  useEffect(() => { if (!loaded) void load(); }, [loaded, load]);
  const c2024 = useEngineContent(records.some(r => r.build.edition !== '5e') ? '5.5e' : null).compiled;
  const c2014 = useEngineContent(records.some(r => r.build.edition === '5e') ? '5e' : null).compiled;
  return useMemo(() => records.flatMap(record => {
    const compiled = record.build.edition === '5e' ? c2014 : c2024;
    return compiled ? [{ record, sheet: deriveRecord(record, compiled.content).sheet }] : [];
  }), [records, c2014, c2024]);
}
