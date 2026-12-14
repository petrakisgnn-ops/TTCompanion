/**
 * The one way to derive a CharacterRecord: its build (equipment from the inventory) against the
 * content, with the character's own custom items made visible to the engine:
 *  - equipped custom armor / shields resolve their AC (base item's, or their own base AC) + magic bonus;
 *  - any other equipped custom item with an AC bonus (a +1 ring) becomes an `ac` modifier.
 */
import { derive, type ArmorStats, type ContentIndex, type DeriveResult, type ManualEffect } from '../engine';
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

export function withCustomItems(content: ContentIndex, items: CustomItem[]): ContentIndex {
  if (!items.length) return content;
  const byName = new Map(items.map(i => [i.name.toLowerCase(), i]));
  return {
    ...content,
    armor: (ref: RefId) => {
      if (!isCustomRef(ref)) return content.armor(ref);
      const item = byName.get(ref.name.toLowerCase());
      return item ? customArmor(item, content) : undefined;
    },
  };
}

export function deriveRecord(record: CharacterRecord, content: ContentIndex): DeriveResult {
  const build = toEngineBuild(record);
  const equippedCustom = record.inventory.filter(i => i.equipped && isCustomRef(i.itemRef));
  const extra: ManualEffect[] = equippedCustom.flatMap(inv => {
    const item = record.customItems.find(c => c.name.toLowerCase() === inv.itemRef.name.toLowerCase());
    return item && item.kind === 'other' && item.acBonus
      ? [{ label: item.name, effect: { kind: 'modifier' as const, target: 'ac' as const, value: item.acBonus } }]
      : [];
  });
  return derive(
    extra.length ? { ...build, overrides: [...(build.overrides ?? []), ...extra] } : build,
    withCustomItems(content, record.customItems),
  );
}
