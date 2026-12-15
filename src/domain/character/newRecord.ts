import type { AbilityScoreSet, CharacterBuild } from '../engine';
import type { RefId } from '../reference/types';
import type { DashboardLayout } from '../widgets/types';
import { emptyPlayState, type CharacterRecord } from './record';

/** A fresh schema-2 character: origins and first class chosen, every other choice still pending. */
export function newCharacterRecord(args: {
  id: string;
  name: string;
  edition: CharacterBuild['edition'];
  abilityBase: AbilityScoreSet;
  species: RefId;
  lineage?: RefId | null;
  background: RefId;
  firstClass: RefId;
  dashboard: DashboardLayout;
  /** D&D: World of Warcraft class this character is built as ("Mage" → a Wizard). */
  wowClass?: string | null;
}): CharacterRecord {
  return {
    schema: 2,
    id: args.id,
    name: args.name,
    build: {
      edition: args.edition, abilityBase: args.abilityBase, species: args.species, lineage: args.lineage ?? null,
      background: args.background, levels: [{ classRef: args.firstClass, hpRoll: 'average' }], decisions: {}, equipment: [],
    },
    // HP starts "full": viewPlay clamps to the derived maximum, so any large number works until the first derive.
    play: emptyPlayState(Number.MAX_SAFE_INTEGER),
    inventory: [], customItems: [], learnedSpells: [], masteredWeapons: [], alignment: null,
    personality: { trait: '', ideal: '', bond: '', flaw: '' },
    appearance: { age: '', height: '', weight: '', eyes: '', skin: '', hair: '' },
    notes: '', dashboard: args.dashboard,
    ...(args.wowClass ? { wowClass: args.wowClass } : {}),
  };
}
