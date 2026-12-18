import { useMemo, useState } from 'react';
import type { DerivedSheet, SpellcastingLine } from '../../../domain/engine';
import { refKey, type RefId } from '../../../domain/reference/types';
import type { CharacterRecord } from '../../../domain/character/record';
import type { CompiledContent } from '../../../data/compile';
import { useCharacterRecordStore } from '../../../stores/characterRecordStore';
import { Sheet } from '../../../ui/Sheet';
import { openReference } from '../../../stores/referencePopupStore';
import { Section, SmallButton } from './ui';
import { bookSpells, classSpellsByLevel, copyCost } from './spellbookRules';

const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];

/**
 * A Wizard's spellbook: spells written while levelling (chosen on the Choices tab / at level-up)
 * plus spells copied from scrolls or other books, with the copying cost.
 */
export function Spellbook({ record, sheet, line, compiled, maxLevel }: {
  record: CharacterRecord; sheet: DerivedSheet; line: SpellcastingLine; compiled: CompiledContent; maxLevel: number;
}) {
  const [copying, setCopying] = useState(false);
  const book = bookSpells(record, sheet, line, compiled);
  const update = useCharacterRecordStore(s => s.update);
  const removeCopied = (ref: RefId) => void update(record.id, r => ({ ...r, learnedSpells: r.learnedSpells.filter(s => refKey(s) !== refKey(ref)) }));

  const levels = [...new Set(book.map(b => b.level))];
  return (
    <Section title={`${line.classRef.name} spellbook`} right={
      <div className="flex items-center gap-2">
        <span className="text-xs font-bold text-[var(--color-muted)]">{book.length} spells</span>
        <SmallButton onClick={() => setCopying(true)}>Copy a spell</SmallButton>
      </div>
    }>
      {!book.length && <p className="text-sm text-[var(--color-muted)]">Empty — pick your spellbook spells on the Choices tab.</p>}
      {levels.map(l => (
        <div key={l} className="mb-2">
          <p className="text-[11px] font-bold uppercase text-[var(--color-faint)] mb-1">{ORD[l]} level</p>
          <ul className="flex flex-col gap-1">
            {book.filter(b => b.level === l).map(b => (
              <li key={refKey(b.ref)} className="flex items-center gap-2 text-sm">
                <button type="button" onClick={() => openReference({ kind: 'spell', name: b.ref.name, source: b.ref.source })}
                  className="flex-1 text-left text-[var(--color-text-2)] hover:text-amber-300">{b.ref.name}</button>
                {b.origin === 'copied' && <>
                  <span className="text-[10px] uppercase text-[var(--color-faint)]">copied</span>
                  <button type="button" aria-label={`Remove ${b.ref.name} from spellbook`} onClick={() => removeCopied(b.ref)}
                    className="w-8 h-8 flex items-center justify-center text-[var(--color-muted)]"><span className="msym" style={{ fontSize: 16 }}>close</span></button>
                </>}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {copying && <CopySpellSheet record={record} line={line} compiled={compiled} maxLevel={maxLevel}
        inBook={new Set(book.map(b => refKey(b.ref)))} onClose={() => setCopying(false)} />}
    </Section>
  );
}

function CopySpellSheet({ record, line, compiled, maxLevel, inBook, onClose }: {
  record: CharacterRecord; line: SpellcastingLine; compiled: CompiledContent; maxLevel: number; inBook: Set<string>; onClose: () => void;
}) {
  const update = useCharacterRecordStore(s => s.update);
  const [level, setLevel] = useState(1);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<RefId | null>(null);
  const [pay, setPay] = useState(true);
  const byLevel = useMemo(() => classSpellsByLevel(compiled, line.classRef.name), [compiled, line.classRef.name]);
  const q = query.trim().toLowerCase();
  const list = (byLevel.get(level) ?? []).filter(s => !inBook.has(refKey(s.ref)) && (!q || s.label.toLowerCase().includes(q)));
  const cost = copyCost(level);
  const gold = record.play.currency.gp;
  const canPay = gold >= cost.gp;

  const copy = () => {
    if (!picked) return;
    void update(record.id, r => ({
      ...r,
      learnedSpells: [...r.learnedSpells, { name: picked.name, source: picked.source }],
      play: pay && canPay ? { ...r.play, currency: { ...r.play.currency, gp: r.play.currency.gp - cost.gp } } : r.play,
    }));
    onClose();
  };

  return (
    <Sheet icon="menu_book" title="Copy a spell into your spellbook" onClose={onClose}>
      <p className="text-sm text-[var(--color-muted)] mb-3">
        From a scroll or another wizard's book. Copying takes {cost.hours} hours and {cost.gp} gp of inks for a {ORD[level]}-level spell.
      </p>
      <div className="flex gap-1 overflow-x-auto mb-2">
        {Array.from({ length: maxLevel }, (_, i) => i + 1).map(l => (
          <button key={l} type="button" onClick={() => { setLevel(l); setPicked(null); }}
            className={`shrink-0 min-h-[36px] rounded-xl px-3 text-xs font-bold ${l === level ? 'bg-[var(--color-gold)] text-[var(--color-gold-on)]' : 'bg-[var(--color-raised)] text-[var(--color-muted)]'}`}>
            {ORD[l]}
          </button>
        ))}
      </div>
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search…" aria-label="Search spells"
        className="w-full mb-2 rounded-xl bg-[var(--color-card-inner)] border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-text)]" />
      <ul className="flex flex-col gap-1 max-h-72 overflow-y-auto mb-3">
        {list.map(s => {
          const on = !!picked && refKey(picked) === refKey(s.ref);
          return (
            <li key={refKey(s.ref)}>
              <button type="button" aria-pressed={on} onClick={() => setPicked(s.ref)}
                className={`w-full min-h-[40px] rounded-xl px-3 text-left text-sm font-semibold border ${on ? 'bg-[var(--color-gold)] text-[var(--color-gold-on)] border-transparent' : 'bg-[var(--color-raised)] text-[var(--color-text-2)] border-[var(--color-border)]'}`}>
                {s.label} <span className="text-[10px] opacity-60">{s.ref.source}</span>
              </button>
            </li>
          );
        })}
        {!list.length && <li className="text-sm text-[var(--color-muted)]">No spells to copy at this level.</li>}
      </ul>
      <label className="flex items-center gap-2 text-sm text-[var(--color-text-2)] mb-3">
        <input type="checkbox" checked={pay && canPay} disabled={!canPay} onChange={e => setPay(e.target.checked)} />
        Pay {cost.gp} gp from your coin purse {canPay ? `(you have ${gold} gp)` : `— you have only ${gold} gp`}
      </label>
      <SmallButton tone="gold" disabled={!picked} onClick={copy}>{picked ? `Copy ${picked.name}` : 'Pick a spell'}</SmallButton>
    </Sheet>
  );
}
