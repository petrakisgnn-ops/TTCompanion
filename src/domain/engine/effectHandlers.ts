import type { SourcedEffect } from './collect';
import type { Effect } from './types';

/**
 * Effects are not applied directly: each handler drops its effect into a typed bucket, and the
 * sheet sections (sections/*.ts) compute final numbers from the buckets in a fixed order.
 * That keeps ordering rules (abilities before anything that reads a modifier) in one place.
 */
export interface Accumulator {
  abilityOps: Sourced<Extract<Effect, { kind: 'abilityScore' }>>[];
  proficiencies: Sourced<Extract<Effect, { kind: 'proficiency' }>>[];
  acFormulas: Sourced<Extract<Effect, { kind: 'acFormula' }>>[];
  modifiers: Sourced<Extract<Effect, { kind: 'modifier' }>>[];
  speeds: Sourced<Extract<Effect, { kind: 'speed' }>>[];
  senses: Sourced<Extract<Effect, { kind: 'sense' }>>[];
  defenses: Sourced<Extract<Effect, { kind: 'defense' }>>[];
  resources: Sourced<Extract<Effect, { kind: 'resource' }>>[];
  spells: Sourced<Extract<Effect, { kind: 'spell' }>>[];
  weaponMastery: Sourced<Extract<Effect, { kind: 'weaponMastery' }>>[];
  spellcasting: Sourced<Extract<Effect, { kind: 'spellcasting' }>>[];
  /** Messages from handlers (e.g. unknown custom handler) — surfaced as warnings. */
  problems: string[];
}

export interface Sourced<E> {
  effect: E;
  from: SourcedEffect['from'];
  label: string;
}

export const emptyAccumulator = (): Accumulator => ({
  abilityOps: [], proficiencies: [], acFormulas: [], modifiers: [], speeds: [], senses: [],
  defenses: [], resources: [], spells: [], weaponMastery: [], spellcasting: [], problems: [],
});

type HandlerMap = { [K in Effect['kind']]: (se: Sourced<Extract<Effect, { kind: K }>>, acc: Accumulator) => void };

const handlers: HandlerMap = {
  abilityScore: (se, acc) => { acc.abilityOps.push(se); },
  proficiency: (se, acc) => { acc.proficiencies.push(se); },
  acFormula: (se, acc) => { acc.acFormulas.push(se); },
  modifier: (se, acc) => { acc.modifiers.push(se); },
  speed: (se, acc) => { acc.speeds.push(se); },
  sense: (se, acc) => { acc.senses.push(se); },
  defense: (se, acc) => { acc.defenses.push(se); },
  resource: (se, acc) => { acc.resources.push(se); },
  spell: (se, acc) => { acc.spells.push(se); },
  weaponMastery: (se, acc) => { acc.weaponMastery.push(se); },
  spellcasting: (se, acc) => { acc.spellcasting.push(se); },
  custom: (se, acc) => {
    const fn = customHandlers.get(se.effect.handlerId);
    if (!fn) { acc.problems.push(`No custom effect handler "${se.effect.handlerId}" (from ${se.label}).`); return; }
    fn(se.effect.params ?? {}, se, acc);
  },
};

// ── Custom effects: the escape hatch for the ~10% of features no primitive covers ───────────

export type CustomEffectHandler = (
  params: Record<string, unknown>,
  source: Sourced<Extract<Effect, { kind: 'custom' }>>,
  acc: Accumulator,
) => void;

const customHandlers = new Map<string, CustomEffectHandler>();

/** Register a handler for `{ kind: 'custom', handlerId }`. One file per weird feature. */
export function registerCustomEffect(handlerId: string, fn: CustomEffectHandler): void {
  customHandlers.set(handlerId, fn);
}

export function accumulate(effects: SourcedEffect[]): Accumulator {
  const acc = emptyAccumulator();
  for (const se of effects) {
    const handler = handlers[se.effect.kind] as (s: SourcedEffect, a: Accumulator) => void;
    handler(se, acc);
  }
  return acc;
}
