import { openReference } from '../stores/referencePopupStore';
import { bookSpells } from '../features/character/v2/spellbookRules';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../data/db';
import type { StoredSpell } from '../data/db';
import { refKey, type RefId } from '../domain/reference/types';
import { registerWidget } from './registry';
import type { WidgetProps } from './registry';

const SCHOOL_SHORT: Record<string, string> = { A: 'Abj', C: 'Con', D: 'Div', E: 'Enc', V: 'Evo', I: 'Ill', N: 'Nec', T: 'Tra' };

/**
 * What this character can cast today: cantrips and known spells, prepared spells, and spells
 * granted by species / feats / subclass (always prepared). Choosing them happens on the
 * character sheet's Spells tab; here you can unprepare one or open its description.
 */
function PreparedSpellsWidget({ ch }: WidgetProps) {
  const navigate = useNavigate();
  // Lookup result tagged with the list it was computed for, so a stale result is never shown.
  const [lookup, setLookup] = useState<{ key: string; spells: Map<string, StoredSpell> }>({ key: '', spells: new Map() });
  const prepared = ch.record.play.preparedSpells;
  const rows = useMemo(() => {
    const out = new Map<string, { ref: RefId; tag?: string; removable: boolean }>();
    // A spellbook only holds spells you may prepare — they're castable once prepared, not before.
    const inBook = new Set(ch.sheet.spellcasting.filter(l => l.spellbook)
      .flatMap(l => bookSpells(ch.record, ch.sheet, l, ch.compiled).map(b => refKey(b.ref))));
    for (const s of ch.record.learnedSpells) if (!inBook.has(refKey(s))) out.set(refKey(s), { ref: s, removable: false });
    for (const s of prepared) out.set(refKey(s), { ref: s, removable: true });
    for (const g of ch.sheet.spells) if (g.mode !== 'expanded' && g.mode !== 'spellbook') out.set(refKey(g.spell), { ref: g.spell, tag: g.source.label, removable: false });
    return [...out.values()];
  }, [ch.record, prepared, ch.sheet, ch.compiled]);
  const key = rows.map(r => refKey(r.ref)).sort().join(',');
  const resolved = lookup.key === key ? lookup.spells : new Map<string, StoredSpell>();

  useEffect(() => {
    if (!rows.length) return;
    let cancelled = false;
    void db.spells.bulkGet(rows.map(r => refKey(r.ref))).then(list => {
      if (!cancelled) setLookup({ key, spells: new Map(list.filter((s): s is StoredSpell => !!s).map(s => [s._key, s])) });
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` captures the rows' contents
  }, [key]);

  const sorted = rows
    .map(r => ({ ...r, spell: resolved.get(refKey(r.ref)) }))
    .sort((a, b) => (a.spell?.level ?? 0) - (b.spell?.level ?? 0) || a.ref.name.localeCompare(b.ref.name));
  const unprepare = (ref: RefId) => ch.act.play(p => ({ ...p, preparedSpells: p.preparedSpells.filter(s => refKey(s) !== refKey(ref)) }));

  return (
    <div className="p-3 space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-[var(--color-text-3)] uppercase tracking-wide">
          Spells {sorted.length > 0 && <span className="ml-1.5 text-[var(--color-faint)] normal-case font-normal">({sorted.length})</span>}
        </p>
        <button onClick={() => void navigate(`/characters/${ch.id}`)} className="text-xs text-amber-500 hover:text-amber-400 font-semibold">Manage</button>
      </div>
      {!sorted.length && <p className="text-xs text-[var(--color-faint)] py-2 text-center">No spells yet — pick them on the character sheet's Spells tab.</p>}
      <div className="space-y-0.5">
        {sorted.map(({ ref, spell, tag, removable }) => (
          <div key={refKey(ref)} className="flex items-center gap-2">
            <span className="text-xs font-bold text-amber-500 w-5 text-center shrink-0">{spell ? (spell.level === 0 ? 'C' : spell.level) : '?'}</span>
            <button onClick={() => openReference({ kind: 'spell', name: ref.name, source: ref.source })} className="flex-1 text-left text-sm text-[var(--color-text)] hover:text-amber-300 transition-colors min-w-0 truncate capitalize">
              {spell?.name ?? ref.name}
            </button>
            <span className="text-xs text-[var(--color-faint)] shrink-0 truncate max-w-[40%]">{tag ?? (spell ? SCHOOL_SHORT[spell.school] ?? spell.school : '')}</span>
            {removable && <button onClick={() => unprepare(ref)} className="text-[var(--color-faint)] hover:text-red-400 text-xs shrink-0 w-6 h-6" aria-label={`Unprepare ${ref.name}`}>✕</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

registerWidget({ typeId: 'prepared-spells', label: 'Spells', icon: 'menu_book', defaultConfig: {}, defaultSpan: 2, component: PreparedSpellsWidget });
