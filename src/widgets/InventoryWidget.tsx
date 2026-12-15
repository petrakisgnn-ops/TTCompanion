import { openReference } from '../stores/referencePopupStore';
import { useResolvedItems } from '../features/character/useResolvedItems';
import { registerWidget } from './registry';
import type { WidgetProps } from './registry';
import type { InventoryItem } from '../domain/character/types';

const RARITY_COLOR: Record<string, string> = {
  uncommon: 'text-emerald-400', rare: 'text-sky-400', 'very rare': 'text-purple-400', legendary: 'text-amber-400', artifact: 'text-red-400',
};
const keyOf = (i: InventoryItem) => `${i.itemRef.name}|${i.itemRef.source}`.toLowerCase();

/** Equipping armor or a shield here changes AC immediately — the engine reads equipped items. */
function InventoryWidget({ ch }: WidgetProps) {
  const inventory = ch.record.inventory;
  const resolved = useResolvedItems(inventory.map(i => i.itemRef), ch.record.customItems);
  const toggle = (key: string) => ch.act.update(r => ({ ...r, inventory: r.inventory.map(i => (keyOf(i) === key ? { ...i, equipped: !i.equipped } : i)) }));

  if (inventory.length === 0) {
    return <div className="p-3 flex items-center justify-center min-h-[3rem]"><p className="text-xs text-[var(--color-faint)] italic">No items.</p></div>;
  }

  const renderRow = (inv: InventoryItem) => {
    const key = keyOf(inv);
    const item = resolved.get(key);
    const rarity = (item?.rarity ?? '').toLowerCase();
    return (
      <div key={key} className="flex items-center gap-2 px-3 py-2.5 border-b border-[var(--color-border)] last:border-0">
        <button onClick={() => toggle(key)} aria-label={inv.equipped ? `Unequip ${inv.itemRef.name}` : `Equip ${inv.itemRef.name}`}
          className={`w-4 h-4 rounded border-2 shrink-0 transition-colors ${inv.equipped ? 'bg-amber-500 border-amber-500' : 'border-[var(--color-border)] hover:border-amber-500'}`} />
        <button onClick={() => openReference({ kind: 'item', name: inv.itemRef.name, source: inv.itemRef.source })} className="flex-1 text-left text-sm font-medium min-w-0 truncate">{inv.itemRef.name}</button>
        {rarity && rarity !== 'none' && RARITY_COLOR[rarity] && <span className={`text-xs shrink-0 ${RARITY_COLOR[rarity]}`}>{item?.rarity}</span>}
        {inv.quantity > 1 && <span className="text-xs text-[var(--color-muted)] shrink-0">×{inv.quantity}</span>}
      </div>
    );
  };

  const equipped = inventory.filter(i => i.equipped);
  const carried = inventory.filter(i => !i.equipped);
  return (
    <div>
      {equipped.length > 0 && (<>
        <div className="px-3 pt-2.5 pb-0.5"><span className="text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wide">Equipped</span></div>
        {equipped.map(renderRow)}
      </>)}
      {carried.length > 0 && (<>
        <div className="px-3 pt-2.5 pb-0.5"><span className="text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wide">Carried</span></div>
        {carried.map(renderRow)}
      </>)}
    </div>
  );
}

registerWidget({ typeId: 'inventory', label: 'Inventory', icon: 'backpack', defaultConfig: {}, defaultSpan: 2, component: InventoryWidget });
