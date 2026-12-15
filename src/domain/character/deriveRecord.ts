/**
 * The one way to derive a CharacterRecord: its build (equipment from the inventory) against the
 * content, with the character's own custom items made visible to the engine:
 *  - equipped custom armor / shields resolve their AC (base item's, or their own base AC) + magic bonus;
 *  - custom items' AC (non-armor), save and spell bonuses become item effects, like a reference
 *    magic item's (and need attunement when the item says so).
 */
import { derive, type ArmorStats, type ContentIndex, type DeriveResult, type Effect, type ItemEffects } from '../engine';
import type { RefId } from '../reference/types';
import { isCustomRef, type CustomItem } from './customItems';
import { toEngineBuild, type CharacterRecord } from './record';

function customArmor(item: CustomItem, content: ContentIndex): ArmorStats | undefined {
  if (item.kind !== 'armor' && item.kind !== 'shield') return undefined;
  const base = item.baseItem ? content.armor(item.baseItem) : undefined;
  const bonus = (base?.bonus ?? 0) + item.acBonus;
  if (base) return { ...base, bonus: bonus || undefined };
  if (item.kind === 'shield') return { kind: 'shield', ac: item.baseAc ?? 2, bonus: bonus || undefined };
  return item.baseAc ? { kind: 'light', ac: item.baseAc, bonus: bonus || undefined } : undefined;
}

function customEffects(item: CustomItem): ItemEffects | undefined {
  const effects: Effect[] = [];
  // Armor/shield AC bonuses live in their ArmorStats; only other items add a flat AC modifier.
  if (item.acBonus && item.kind !== 'armor' && item.kind !== 'shield') effects.push({ kind: 'modifier', target: 'ac', value: item.acBonus });
  if (item.saveBonus) effects.push({ kind: 'modifier', target: 'save', value: item.saveBonus });
  if (item.spellAttackBonus) effects.push({ kind: 'modifier', target: 'spellAttack', value: item.spellAttackBonus });
  if (item.spellDcBonus) effects.push({ kind: 'modifier', target: 'spellSaveDc', value: item.spellDcBonus });
  return effects.length ? { effects, requiresAttunement: item.requiresAttunement } : undefined;
}

export function withCustomItems(content: ContentIndex, items: CustomItem[]): ContentIndex {
  if (!items.length) return content;
  const byName = new Map(items.map(i => [i.name.toLowerCase(), i]));
  const find = (ref: RefId) => byName.get(ref.name.toLowerCase());
  return {
    ...content,
    armor: (ref: RefId) => {
      if (!isCustomRef(ref)) return content.armor(ref);
      const item = find(ref);
      return item ? customArmor(item, content) : undefined;
    },
    itemEffects: (ref: RefId) => {
      if (!isCustomRef(ref)) return content.itemEffects(ref);
      const item = find(ref);
      return item ? customEffects(item) : undefined;
    },
  };
}

export function deriveRecord(record: CharacterRecord, content: ContentIndex): DeriveResult {
  return derive(toEngineBuild(record), withCustomItems(content, record.customItems));
}
