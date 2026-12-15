import { useEffect, useState } from 'react';
import { db, type StoredMonster, type StoredSpell } from '../../data/db';
import { refKey } from '../../domain/reference/types';
import { renderEntries } from '../../rendering';
import { useReferencePopupStore, type RefKind, type RefTarget } from '../../stores/referencePopupStore';
import { Sheet } from '../../ui/Sheet';
import { ItemView, useItemByKey } from '../compendium/ItemDetailPage';
import { MonsterView } from '../compendium/MonsterDetailPage';
import { SpellView } from '../compendium/SpellDetailPage';
import { DEFAULT_SOURCE, lookupJsonReference, pickReference, type JsonReference } from './lookupReference';

const ICON: Record<RefKind, string> = {
  spell: 'auto_awesome', item: 'swords', creature: 'pets', condition: 'sick', disease: 'coronavirus', feat: 'military_tech',
  race: 'diversity_3', background: 'history_edu', optfeature: 'tune', skill: 'psychology', sense: 'visibility',
  action: 'bolt', variantrule: 'gavel',
};

/**
 * The reference popup, mounted once in the app. Shows the top of the popup stack over the current
 * page; closing pops back to the previous popup, or to the page, which never navigated away.
 */
export function ReferencePopup() {
  const { stack, close } = useReferencePopupStore();
  const top = stack[stack.length - 1];
  if (!top) return null;
  return (
    <Sheet key={stack.length} icon={ICON[top.kind]} title={stack.length > 1 ? `${top.name} (${stack.length})` : top.name} onClose={close}>
      <ReferenceBody target={top} />
    </Sheet>
  );
}

function ReferenceBody({ target }: { target: RefTarget }) {
  switch (target.kind) {
    case 'spell': return <SpellRef target={target} />;
    case 'item': return <ItemRef target={target} />;
    case 'creature': return <CreatureRef target={target} />;
    default: return <JsonRef target={target} />;
  }
}

const Missing = ({ target }: { target: RefTarget }) => (
  <p className="text-sm text-[var(--color-muted)]">No details for “{target.name}” in your data{target.source ? ` (${target.source})` : ''}.</p>
);
const Loading = () => <p className="text-sm text-[var(--color-muted)] animate-pulse">Loading…</p>;

/** Loads a record from an IndexedDB table by exact key, falling back to the same name from any source. */
function useDbLookup<T extends { name: string; source: string }>(
  target: RefTarget, table: { get(key: string): Promise<T | undefined>; where(index: string): { equalsIgnoreCase(v: string): { toArray(): Promise<T[]> } } },
): { value: T | null; missing: boolean } {
  const want = refKey({ name: target.name, source: target.source ?? DEFAULT_SOURCE[target.kind] });
  const [state, setState] = useState<{ key: string; value: T | null; missing: boolean }>({ key: '', value: null, missing: false });
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const exact = await table.get(want);
      const found = exact ?? pickReference(await table.where('name').equalsIgnoreCase(target.name).toArray(), target.name, target.source ?? DEFAULT_SOURCE[target.kind]);
      if (!cancelled) setState({ key: want, value: found ?? null, missing: !found });
    })();
    return () => { cancelled = true; };
  }, [want, table, target.name, target.source, target.kind]);
  return state.key === want ? { value: state.value, missing: state.missing } : { value: null, missing: false };
}

function SpellRef({ target }: { target: RefTarget }) {
  const { value, missing } = useDbLookup<StoredSpell>(target, db.spells);
  if (missing) return <Missing target={target} />;
  return value ? <SpellView spell={value} /> : <Loading />;
}

function CreatureRef({ target }: { target: RefTarget }) {
  const { value, missing } = useDbLookup<StoredMonster>(target, db.monsters);
  if (missing) return <Missing target={target} />;
  return value ? <MonsterView monster={value} /> : <Loading />;
}

function ItemRef({ target }: { target: RefTarget }) {
  // Custom (player-made) items and exact reference keys go through the item page's loader.
  const key = refKey({ name: target.name, source: target.source ?? DEFAULT_SOURCE.item });
  const exact = useItemByKey(key);
  const fallback = useDbLookup(target, db.items);
  if (exact.item) return <ItemView item={exact.item} />;
  if (exact.notFound && fallback.value) return <ItemView item={fallback.value} />;
  if (exact.notFound && fallback.missing) return <Missing target={target} />;
  return <Loading />;
}

function JsonRef({ target }: { target: RefTarget }) {
  const id = `${target.kind}:${target.name}|${target.source ?? ''}`;
  const [state, setState] = useState<{ id: string; ref: JsonReference | null; missing: boolean }>({ id: '', ref: null, missing: false });
  useEffect(() => {
    let cancelled = false;
    lookupJsonReference(target.kind, target.name, target.source).then(
      ref => { if (!cancelled) setState({ id, ref: ref ?? null, missing: !ref }); },
      () => { if (!cancelled) setState({ id, ref: null, missing: true }); },
    );
    return () => { cancelled = true; };
  }, [id, target.kind, target.name, target.source]);
  if (state.id !== id) return <Loading />;
  if (!state.ref) return <Missing target={target} />;
  return (
    <div className="text-sm leading-relaxed">
      <p className="text-xs text-[var(--color-faint)] mb-2">{state.ref.source}</p>
      {state.ref.entries ? renderEntries(state.ref.entries) : <p className="text-[var(--color-muted)]">No description.</p>}
    </div>
  );
}
