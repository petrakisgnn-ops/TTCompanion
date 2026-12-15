import { useEffect, useState } from 'react';
import { db } from '../../../data/db';
import { refKey, type RefId } from '../../../domain/reference/types';
import { renderEntries } from '../../../rendering';
import { resolveItemMasteries, type ItemMastery } from '../../compendium/itemMasteryCache';
import type { ActiveCharacter } from '../engine/useActiveCharacter';
import { Section } from './ui';

interface Row { ref: RefId; mastery: ItemMastery | null }

/**
 * Pick which weapons' Mastery properties you use (2024). The count comes from the engine
 * (Fighter 3→6, Barbarian/Paladin/Ranger/Rogue 2, …); candidates are the weapons you carry.
 */
export function WeaponMastery({ ch }: { ch: ActiveCharacter }) {
  const limit = ch.sheet.weaponMasteryCount;
  const [lookup, setLookup] = useState<{ key: string; rows: Row[] }>({ key: '', rows: [] });
  const refs = ch.record.inventory.map(i => i.itemRef);
  const key = refs.map(refKey).sort().join(',');

  useEffect(() => {
    if (!limit || !refs.length) return;
    let cancelled = false;
    void (async () => {
      const items = await db.items.bulkGet(refs.map(refKey));
      const withMastery = refs.map((ref, i) => ({ ref, m: items[i]?.mastery })).filter(x => Array.isArray(x.m) && x.m.length > 0);
      const names = withMastery.map(x => String((x.m as unknown[])[0]));
      const defs = await resolveItemMasteries(names);
      const byName = new Map(defs.map(d => [d.name.toLowerCase(), d]));
      const rows = withMastery.map((x, i) => ({ ref: x.ref, mastery: byName.get(names[i].split('|')[0].toLowerCase()) ?? null }));
      if (!cancelled) setLookup({ key, rows });
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` captures the inventory's contents
  }, [key, limit]);

  if (!limit) return null;
  const rows = lookup.key === key ? lookup.rows : [];
  const mastered = new Set(ch.record.masteredWeapons.map(refKey));
  const toggle = (ref: RefId) => ch.act.update(r => ({
    ...r,
    masteredWeapons: mastered.has(refKey(ref)) ? r.masteredWeapons.filter(w => refKey(w) !== refKey(ref)) : [...r.masteredWeapons, ref],
  }));

  return (
    <Section title="Weapon Mastery" right={<span className="text-xs font-bold text-[var(--color-muted)]">{mastered.size}/{limit}</span>}>
      {!rows.length && <p className="text-sm text-[var(--color-muted)]">Carry weapons with a Mastery property to pick them here.</p>}
      <div className="flex flex-col gap-1.5">
        {rows.map(r => {
          const on = mastered.has(refKey(r.ref));
          return (
            <div key={refKey(r.ref)} className={`rounded-xl border ${on ? 'border-[var(--color-border-accent)] bg-amber-500/10' : 'border-[var(--color-border)] bg-[var(--color-raised)]'}`}>
              <button type="button" aria-pressed={on} disabled={!on && mastered.size >= limit} onClick={() => toggle(r.ref)}
                className="w-full text-left px-3 py-2 disabled:opacity-40">
                <span className="text-sm font-semibold text-[var(--color-text-2)]">
                  {on ? '◆ ' : ''}{r.ref.name}{r.mastery && <span className="text-amber-400"> — {r.mastery.name}</span>}
                </span>
              </button>
              {on && r.mastery?.entries && <div className="text-xs text-[var(--color-text-3)] leading-relaxed px-3 pb-2 -mt-1">{renderEntries(r.mastery.entries)}</div>}
            </div>
          );
        })}
      </div>
    </Section>
  );
}
