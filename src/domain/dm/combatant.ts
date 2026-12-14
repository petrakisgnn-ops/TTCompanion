import type { LobbyPlayer } from '../session/types';
import type { DeployedInstance, Disposition, PcCombatMeta } from './types';

/**
 * The one shape the combat tracker/roster UI is allowed to depend on — never on
 * a character record or DeployedInstance directly. A PC row is a read-only projection; an
 * NPC row is DM-editable. Built by recordToCombatant (domain/character/projections) and the adapters below.
 */
export interface CombatantView {
  id: string;
  kind: 'pc' | 'npc';
  name: string;
  subtitle: string;
  ac: number;
  hp: { current: number; max: number };
  passivePerception: number | null;
  conditions: string[];
  initiative: number | null;
  disposition: Disposition | null;
  editable: boolean;
  /** Snapshot dex mod, used only for the initiative tiebreak — not displayed. */
  dexMod: number;
}

export function npcToCombatant(instance: DeployedInstance): CombatantView {
  return {
    id: instance.id,
    kind: 'npc',
    name: instance.name,
    subtitle: instance.source?.name ? `based on ${instance.source.name}` : '',
    ac: instance.ac,
    hp: instance.hp,
    passivePerception: null,
    conditions: instance.conditions.map(c => c.name),
    initiative: instance.initiative,
    disposition: instance.disposition,
    editable: true,
    dexMod: instance.dexMod,
  };
}

/**
 * A remote lobby player, projected into a roster row. Read-only: HP/AC are the snapshot the player
 * reported when joining (they don't live-update from the player's device yet). `id` is namespaced
 * with `lobby-` so it never collides with a local character id, and initiative reuses pcMeta.
 */
export function lobbyPlayerToCombatant(player: LobbyPlayer, meta: PcCombatMeta | undefined): CombatantView {
  const snap = player.character;
  return {
    id: `lobby-${player.uid}`,
    kind: 'pc',
    name: snap?.name ?? player.name,
    subtitle: snap ? `${snap.race} · ${snap.classes}` : 'Player (no character)',
    ac: snap?.ac ?? 10,
    hp: snap?.hp ?? { current: 0, max: 0 },
    passivePerception: null,
    conditions: [],
    initiative: meta?.initiative ?? null,
    disposition: null,
    editable: false,
    dexMod: 0,
  };
}

/** Initiative desc, dex mod desc tiebreak, name asc as a last resort. Used to seed combat order — the DM can drag to override afterward. */
export function sortByInitiative(views: CombatantView[]): CombatantView[] {
  return [...views].sort((a, b) =>
    (b.initiative ?? -Infinity) - (a.initiative ?? -Infinity) ||
    b.dexMod - a.dexMod ||
    a.name.localeCompare(b.name),
  );
}
