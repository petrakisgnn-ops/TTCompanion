import { useMemo, useState } from 'react';
import { ABILITIES, type Ability, type AbilityScoreSet } from '../../../domain/engine';
import { refKey, type RefId } from '../../../domain/reference/types';

/** Searchable single-pick list of content refs (species, backgrounds, classes). */
export function RefPicker({ items, value, onChange, placeholder }: {
  items: RefId[];
  value: RefId | null | undefined;
  onChange: (ref: RefId) => void;
  placeholder: string;
}) {
  const [query, setQuery] = useState('');
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter(i => i.name.toLowerCase().includes(q)) : items;
  }, [items, query]);
  const selected = value ? refKey(value) : null;
  return (
    <div className="flex flex-col gap-2">
      <input
        value={query}
        onChange={e => setQuery(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl bg-[var(--color-card-inner)] border border-[var(--color-border)] px-3 py-2.5 text-sm text-[var(--color-text)]"
      />
      <div className="flex flex-col gap-1 max-h-[50vh] overflow-y-auto">
        {list.map(i => {
          const on = selected === refKey(i);
          return (
            <button
              key={refKey(i)}
              type="button"
              onClick={() => onChange(i)}
              className={`min-h-[44px] flex items-center justify-between rounded-xl px-3 text-left border ${
                on ? 'bg-[var(--color-gold)] text-[var(--color-gold-on)] border-transparent' : 'bg-[var(--color-raised)] text-[var(--color-text-2)] border-[var(--color-border)]'
              }`}
            >
              <span className="font-semibold text-sm">{i.name}</span>
              <span className={`text-[10px] font-bold ${on ? '' : 'text-[var(--color-faint)]'}`}>{i.source}</span>
            </button>
          );
        })}
        {!list.length && <p className="text-sm text-[var(--color-muted)] px-1">No matches.</p>}
      </div>
    </div>
  );
}

const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
const POINT_COST: Record<number, number> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };

/** Point-buy cost, or null when a score is outside 8–15 (rolled / manual scores). */
export function pointBuyCost(scores: AbilityScoreSet): number | null {
  let total = 0;
  for (const a of ABILITIES) {
    const c = POINT_COST[scores[a]];
    if (c === undefined) return null;
    total += c;
  }
  return total;
}

/** Base scores BEFORE any bonus — the engine adds species/background/feat bonuses itself. */
export function AbilityBaseEditor({ value, onChange }: { value: AbilityScoreSet; onChange: (v: AbilityScoreSet) => void }) {
  const cost = pointBuyCost(value);
  const set = (a: Ability, n: number) => onChange({ ...value, [a]: Math.max(1, Math.min(30, n)) });
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        {ABILITIES.map(a => (
          <label key={a} className="flex flex-col items-center rounded-xl bg-[var(--color-raised)] border border-[var(--color-border)] py-2">
            <span className="text-[10px] font-bold uppercase text-[var(--color-faint)]">{a}</span>
            <div className="flex items-center gap-1">
              <button type="button" aria-label={`Lower ${a}`} onClick={() => set(a, value[a] - 1)} className="w-9 h-9 text-[var(--color-muted)]">−</button>
              <input
                type="number"
                inputMode="numeric"
                value={value[a]}
                onChange={e => set(a, Number(e.target.value) || 1)}
                className="w-10 text-center bg-transparent font-mono text-lg font-bold text-[var(--color-text)]"
              />
              <button type="button" aria-label={`Raise ${a}`} onClick={() => set(a, value[a] + 1)} className="w-9 h-9 text-[var(--color-muted)]">+</button>
            </div>
          </label>
        ))}
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <button type="button" onClick={() => onChange(Object.fromEntries(ABILITIES.map((a, i) => [a, STANDARD_ARRAY[i]])) as AbilityScoreSet)}
          className="rounded-xl px-3 py-2 text-xs font-bold bg-[var(--color-raised)] border border-[var(--color-border)] text-[var(--color-text-2)]">
          Standard array
        </button>
        <button type="button" onClick={() => onChange(Object.fromEntries(ABILITIES.map(a => [a, 8])) as AbilityScoreSet)}
          className="rounded-xl px-3 py-2 text-xs font-bold bg-[var(--color-raised)] border border-[var(--color-border)] text-[var(--color-text-2)]">
          Point buy (all 8)
        </button>
        <span className={`text-xs font-semibold ${cost !== null && cost > 27 ? 'text-[var(--color-bad)]' : 'text-[var(--color-muted)]'}`}>
          {cost === null ? 'Custom / rolled scores' : `Point buy: ${cost} / 27`}
        </span>
      </div>
      <p className="text-xs text-[var(--color-faint)]">Enter scores before species, background or feat bonuses — those are added automatically.</p>
    </div>
  );
}
