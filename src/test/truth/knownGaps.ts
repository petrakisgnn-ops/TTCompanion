/**
 * Reviewed differences between the companion and the web-sourced truth (tools/truth-oracle), one
 * entry per app bug. `field` is matched against the mismatch's field name ("ac", "skills.Arcana",
 * "resources.portent", "decision skills Primal Knowledge", …) for the listed characters only.
 * Fixing a bug: make the change, delete its entry, and the affected characters must then match.
 */
export interface KnownGap { key: string; ids: string[]; field: RegExp; reason: string }

export const KNOWN_GAPS: KnownGap[] = [
  { key: 'atCantrips', field: /^spellcasting\.cantrips$/,
    reason: "Not a bug: the app gives Mage Hand separately (checked under alwaysPrepared) plus 2 cantrip picks \u2014 3 in total, as the rules say.",
    ids: ["rogue-arcane-trickster"] },
];
