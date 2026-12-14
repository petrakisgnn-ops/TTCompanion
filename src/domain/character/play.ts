/**
 * Table-state rules on top of a derived sheet. Pure: (play, sheet) → new play.
 *
 * Maximums always come from the sheet, never from the play state, so leveling up, changing a
 * feat or losing a CON point never needs a "recompute resources" step: remaining = max − used.
 */
import type { DerivedSheet, ResourceLine } from '../engine';
import type { PlayState } from './record';

export const effectiveMaxHp = (play: PlayState, sheet: DerivedSheet): number =>
  Math.max(1, sheet.hpMax.value + (play.maxHpModifier ?? 0));

export interface ResourceView extends ResourceLine { used: number; remaining: number }

/** What the UI shows: current values clamped to today's maximums. */
export function viewPlay(play: PlayState, sheet: DerivedSheet) {
  const maxHp = effectiveMaxHp(play, sheet);
  return {
    maxHp,
    hpCurrent: Math.min(play.hpCurrent, maxHp),
    hpTemp: play.hpTemp,
    hitDiceTotal: sheet.level,
    hitDiceRemaining: Math.max(0, sheet.level - play.hitDiceSpent),
    resources: sheet.resources.map((r): ResourceView => {
      const used = Math.min(r.max, play.resourcesUsed[r.id] ?? 0);
      return { ...r, used, remaining: r.max - used };
    }),
    slots: sheet.spellSlots.map((max, i) => ({ level: i + 1, max, remaining: Math.max(0, max - (play.slotsUsed[i] ?? 0)) })).filter(s => s.max > 0),
    pact: sheet.pactMagic ? { ...sheet.pactMagic, remaining: Math.max(0, sheet.pactMagic.slots - play.pactSlotsUsed) } : undefined,
  };
}

// ── Hit points ──────────────────────────────────────────────────────────────

/** Damage burns temporary HP first. Taking damage at 0 HP is a death-save failure (two on a crit). */
export function takeDamage(play: PlayState, sheet: DerivedSheet, amount: number, critical = false): PlayState {
  const dmg = Math.max(0, Math.floor(amount));
  const fromTemp = Math.min(play.hpTemp, dmg);
  const current = Math.min(play.hpCurrent, effectiveMaxHp(play, sheet));
  const next = { ...play, hpTemp: play.hpTemp - fromTemp, hpCurrent: Math.max(0, current - (dmg - fromTemp)) };
  if (current === 0 && dmg > 0) {
    next.deathSaves = { ...play.deathSaves, failures: Math.min(3, play.deathSaves.failures + (critical ? 2 : 1)) };
  }
  return next;
}

/** Healing caps at max HP; any healing from 0 ends dying (death saves reset). */
export function heal(play: PlayState, sheet: DerivedSheet, amount: number): PlayState {
  const max = effectiveMaxHp(play, sheet);
  const current = Math.min(play.hpCurrent, max);
  const healed = Math.min(max, current + Math.max(0, Math.floor(amount)));
  return { ...play, hpCurrent: healed, ...(current === 0 && healed > 0 ? { deathSaves: { successes: 0, failures: 0 } } : {}) };
}

/** Temporary HP don't stack: keep the higher value. */
export const gainTempHp = (play: PlayState, amount: number): PlayState => ({ ...play, hpTemp: Math.max(play.hpTemp, Math.max(0, Math.floor(amount))) });
export const setTempHp = (play: PlayState, amount: number): PlayState => ({ ...play, hpTemp: Math.max(0, Math.floor(amount)) });

export function spendHitDie(play: PlayState, sheet: DerivedSheet, hpGained: number): PlayState {
  if (play.hitDiceSpent >= sheet.level) return play;
  return heal({ ...play, hitDiceSpent: play.hitDiceSpent + 1 }, sheet, hpGained);
}

// ── Resources & slots ───────────────────────────────────────────────────────

export function spendResource(play: PlayState, sheet: DerivedSheet, id: string, n = 1): PlayState {
  const line = sheet.resources.find(r => r.id === id);
  if (!line) return play;
  const used = Math.min(line.max, (play.resourcesUsed[id] ?? 0) + n);
  return { ...play, resourcesUsed: { ...play.resourcesUsed, [id]: used } };
}

export function restoreResource(play: PlayState, id: string, n = 1): PlayState {
  const used = Math.max(0, (play.resourcesUsed[id] ?? 0) - n);
  return { ...play, resourcesUsed: { ...play.resourcesUsed, [id]: used } };
}

export function spendSlot(play: PlayState, sheet: DerivedSheet, spellLevel: number): PlayState {
  const i = spellLevel - 1;
  const max = sheet.spellSlots[i] ?? 0;
  if ((play.slotsUsed[i] ?? 0) >= max) return play;
  const slotsUsed = [...play.slotsUsed];
  slotsUsed[i] = (slotsUsed[i] ?? 0) + 1;
  return { ...play, slotsUsed };
}

export function restoreSlot(play: PlayState, spellLevel: number): PlayState {
  const i = spellLevel - 1;
  const slotsUsed = [...play.slotsUsed];
  slotsUsed[i] = Math.max(0, (slotsUsed[i] ?? 0) - 1);
  return { ...play, slotsUsed };
}

export function spendPactSlot(play: PlayState, sheet: DerivedSheet): PlayState {
  if (!sheet.pactMagic || play.pactSlotsUsed >= sheet.pactMagic.slots) return play;
  return { ...play, pactSlotsUsed: play.pactSlotsUsed + 1 };
}

export const restorePactSlot = (play: PlayState): PlayState => ({ ...play, pactSlotsUsed: Math.max(0, play.pactSlotsUsed - 1) });

// ── Rests ───────────────────────────────────────────────────────────────────

/**
 * Short rest: short-rest pools refill; 2024 pools that "regain one use on a Short Rest" regain
 * that many; Pact Magic slots refill. Spending Hit Dice is a separate action (spendHitDie).
 */
export function shortRest(play: PlayState, sheet: DerivedSheet): PlayState {
  const resourcesUsed = { ...play.resourcesUsed };
  for (const r of sheet.resources) {
    const used = resourcesUsed[r.id] ?? 0;
    if (r.recharge === 'shortRest') resourcesUsed[r.id] = 0;
    else if (r.shortRestRegain) resourcesUsed[r.id] = Math.max(0, used - r.shortRestRegain);
  }
  return { ...play, resourcesUsed, pactSlotsUsed: 0 };
}

/** Long rest: full HP, temp HP gone, every pool and slot back, half your Hit Dice (min 1) back. */
export function longRest(play: PlayState, sheet: DerivedSheet): PlayState {
  const resourcesUsed: Record<string, number> = {};
  for (const [id, used] of Object.entries(play.resourcesUsed)) {
    const line = sheet.resources.find(r => r.id === id);
    if (line && line.recharge === 'manual') resourcesUsed[id] = used;
  }
  return {
    ...play,
    hpCurrent: effectiveMaxHp(play, sheet),
    hpTemp: 0,
    hitDiceSpent: Math.max(0, play.hitDiceSpent - Math.max(1, Math.floor(sheet.level / 2))),
    resourcesUsed,
    slotsUsed: Array(9).fill(0) as number[],
    pactSlotsUsed: 0,
    deathSaves: { successes: 0, failures: 0 },
    concentration: null,
  };
}

// ── Death saves ─────────────────────────────────────────────────────────────

/** Three successes: stable at 0 HP (saves reset). A natural 20 is handled by the caller as heal(1). */
export function recordDeathSave(play: PlayState, success: boolean): PlayState {
  const ds = play.deathSaves;
  if (success) {
    const successes = ds.successes + 1;
    return { ...play, deathSaves: successes >= 3 ? { successes: 0, failures: 0 } : { ...ds, successes } };
  }
  return { ...play, deathSaves: { ...ds, failures: Math.min(3, ds.failures + 1) } };
}
