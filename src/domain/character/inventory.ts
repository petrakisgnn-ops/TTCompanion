/**
 * Inventory & custom-item changes on a CharacterRecord. Pure (record → record).
 * Items are keyed by `name|source` (lowercase), like everywhere else in the app.
 */
import type { RefId } from '../reference/types';
import { CUSTOM_ITEM_SOURCE, customItemRef, type CustomItem } from './customItems';
import type { CharacterRecord } from './record';

export const itemKey = (ref: RefId): string => `${ref.name}|${ref.source}`.toLowerCase();

export function addItem(r: CharacterRecord, ref: RefId): CharacterRecord {
  const key = itemKey(ref);
  return r.inventory.some(i => itemKey(i.itemRef) === key)
    ? { ...r, inventory: r.inventory.map(i => (itemKey(i.itemRef) === key ? { ...i, quantity: i.quantity + 1 } : i)) }
    : { ...r, inventory: [...r.inventory, { itemRef: ref, quantity: 1, equipped: false }] };
}

export const removeItem = (r: CharacterRecord, key: string): CharacterRecord =>
  ({ ...r, inventory: r.inventory.filter(i => itemKey(i.itemRef) !== key) });

/** Quantity ≤ 0 removes the item. */
export const setQuantity = (r: CharacterRecord, key: string, qty: number): CharacterRecord =>
  qty <= 0 ? removeItem(r, key) : { ...r, inventory: r.inventory.map(i => (itemKey(i.itemRef) === key ? { ...i, quantity: qty } : i)) };

export const toggleEquipped = (r: CharacterRecord, key: string): CharacterRecord =>
  ({ ...r, inventory: r.inventory.map(i => (itemKey(i.itemRef) === key ? { ...i, equipped: !i.equipped } : i)) });

/** A character can be attuned to at most this many magic items at once. */
export const ATTUNEMENT_LIMIT = 3;
export const attunedCount = (r: CharacterRecord): number => r.inventory.filter(i => i.attuned).length;

/** Attune / end attunement. Attuning beyond ATTUNEMENT_LIMIT is refused (the record is returned unchanged). */
export function toggleAttuned(r: CharacterRecord, key: string): CharacterRecord {
  const item = r.inventory.find(i => itemKey(i.itemRef) === key);
  if (!item) return r;
  if (!item.attuned && attunedCount(r) >= ATTUNEMENT_LIMIT) return r;
  return { ...r, inventory: r.inventory.map(i => (i === item ? { ...i, attuned: !i.attuned } : i)) };
}

/** Create or update a custom item; renaming keeps inventory entries pointing at it. */
export function saveCustomItem(r: CharacterRecord, item: CustomItem, addToInventory = false): CharacterRecord {
  const previous = r.customItems.find(i => i.id === item.id);
  const customItems = previous ? r.customItems.map(i => (i.id === item.id ? item : i)) : [...r.customItems, item];
  let inventory = r.inventory;
  if (previous && previous.name !== item.name) {
    const oldKey = itemKey({ name: previous.name, source: CUSTOM_ITEM_SOURCE });
    inventory = inventory.map(inv => (itemKey(inv.itemRef) === oldKey ? { ...inv, itemRef: customItemRef(item) } : inv));
  }
  const newKey = itemKey(customItemRef(item));
  if (addToInventory && !inventory.some(inv => itemKey(inv.itemRef) === newKey)) {
    inventory = [...inventory, { itemRef: customItemRef(item), quantity: 1, equipped: false }];
  }
  return { ...r, customItems, inventory };
}

export function removeCustomItem(r: CharacterRecord, customItemId: string): CharacterRecord {
  const item = r.customItems.find(i => i.id === customItemId);
  if (!item) return r;
  const key = itemKey(customItemRef(item));
  return { ...r, customItems: r.customItems.filter(i => i.id !== customItemId), inventory: r.inventory.filter(i => itemKey(i.itemRef) !== key) };
}
