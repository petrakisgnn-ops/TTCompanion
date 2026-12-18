import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db } from '../../data/db';
import type { StoredSpell } from '../../data/db';
import { renderEntries } from '../../rendering';
import {
  LEVEL_ORDINALS, SCHOOL_NAMES, formatComponents, formatDuration, formatRange, formatTime,
} from '../../domain/reference/spellFormat';

interface MetaRowProps { label: string; value: string }
function MetaRow({ label, value }: MetaRowProps) {
  return (
    <div className="flex gap-3 text-sm">
      <span className="text-slate-400 w-28 shrink-0">{label}</span>
      <span>{value}</span>
    </div>
  );
}

export function SpellDetailPage() {
  const { key } = useParams<{ key: string }>();
  const navigate = useNavigate();
  const [spell, setSpell] = useState<StoredSpell | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!key) return;
    void db.spells.get(decodeURIComponent(key)).then(s => {
      if (s) setSpell(s);
      else setNotFound(true);
    });
  }, [key]);

  if (notFound) {
    return (
      <div className="p-4 text-slate-400 text-sm">
        Spell not found.{' '}
        <button onClick={() => void navigate(-1)} className="text-amber-400 underline">Go back</button>
      </div>
    );
  }

  if (!spell) {
    return <div className="p-4 text-slate-400 text-sm animate-pulse">Loading…</div>;
  }

  return (
    <div className="p-4 max-w-xl mx-auto">
      {/* Back */}
      <button
        onClick={() => void navigate(-1)}
        className="text-slate-400 text-sm mb-3 flex items-center gap-1 hover:text-slate-200"
      >
        ← Spells
      </button>
      <SpellView spell={spell} />
    </div>
  );
}

/** A spell's header, casting details and description — used by the spell page and the reference popup. */
export function SpellView({ spell }: { spell: StoredSpell }) {
  const levelLabel =
    spell.level === 0 ? 'Cantrip' : `${LEVEL_ORDINALS[spell.level] ?? spell.level}-level`;
  const school = SCHOOL_NAMES[spell.school] ?? spell.school;

  return (
    <div>
      {/* Header */}
      <h1 className="text-2xl font-bold tracking-tight">{spell.name}</h1>
      <p className="text-slate-400 text-sm mt-0.5">
        {levelLabel} {school} · {spell.source}
      </p>

      {/* Meta */}
      <section className="space-y-1.5 border-y border-white/10 py-3 my-4">
        <MetaRow label="Casting time" value={formatTime(spell.time)} />
        <MetaRow label="Range"        value={formatRange(spell.range)} />
        <MetaRow label="Components"   value={formatComponents(spell.components)} />
        <MetaRow label="Duration"     value={formatDuration(spell.duration)} />
      </section>

      {/* Description */}
      <section className="text-sm leading-relaxed space-y-1">
        {renderEntries(spell.entries)}
        {spell.entriesHigherLevel && spell.entriesHigherLevel.length > 0 && (
          <div className="mt-3 pt-3 border-t border-white/10">
            {renderEntries(spell.entriesHigherLevel)}
          </div>
        )}
      </section>
    </div>
  );
}
