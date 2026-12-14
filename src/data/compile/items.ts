import type { RefId } from '../../domain/reference/types';
import type { ArmorStats } from '../../domain/engine';
import { parseItemArmor } from '../../domain/rules/ac';
import { str, type Raw } from './piece';

/** Armor & shields from items-base.json (`baseitem`) and items.json (`item`, magic armor). */
export function compileArmorIndex(...itemLists: Raw[][]): { ref: RefId; stats: ArmorStats }[] {
  const out: { ref: RefId; stats: ArmorStats }[] = [];
  for (const list of itemLists) {
    for (const item of list) {
      const stats = parseItemArmor(item);
      if (stats) out.push({ ref: { name: str(item.name), source: str(item.source) }, stats });
    }
  }
  return out;
}
