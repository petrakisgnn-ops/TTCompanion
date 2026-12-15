import type { RefId } from '../reference/types';

/** Source key of D&D: World of Warcraft (Wizards of the Coast, 2024 rules). */
export const WOW_SOURCE = 'WoW';
export const WOW_BOOK = 'D&D: World of Warcraft';

/**
 * WoW classes that are a D&D class played with a WoW specialization: a Mage is a Wizard, a Priest
 * a Cleric, and so on. In the data each one is an empty "class" whose subclasses only point at the
 * specializations. Death Knight, Demon Hunter, Hunter and Shaman are real classes of their own
 * (built on the 2024 Paladin, Ranger and Barbarian) and are not listed here.
 */
export const WOW_CLASS_BASES: Readonly<Record<string, RefId>> = {
  Druid: { name: 'Druid', source: 'XPHB' },
  Evoker: { name: 'Sorcerer', source: 'XPHB' },
  Mage: { name: 'Wizard', source: 'XPHB' },
  Monk: { name: 'Monk', source: 'XPHB' },
  Paladin: { name: 'Paladin', source: 'XPHB' },
  Priest: { name: 'Cleric', source: 'XPHB' },
  Rogue: { name: 'Rogue', source: 'XPHB' },
  Warlock: { name: 'Warlock', source: 'XPHB' },
  Warrior: { name: 'Fighter', source: 'XPHB' },
};

/** True for a WoW entry that only points at a D&D class (not playable as a class itself). */
export const isWowPointerClass = (c: { name: string; source: string }): boolean =>
  c.source === WOW_SOURCE && Object.prototype.hasOwnProperty.call(WOW_CLASS_BASES, c.name);

/** "Mage (Wizard 5)" for a character built as a WoW class; plain "Wizard 5" otherwise. */
export function classDisplay(classes: { ref: RefId; level: number }[], wowClass?: string | null): string {
  const line = classes.map(c => `${c.ref.name} ${c.level}`).join(' / ');
  return wowClass ? `${wowClass} (${line})` : line;
}
