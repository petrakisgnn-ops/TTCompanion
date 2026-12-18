import { useMemo, useState } from 'react';
import type { DerivedSheet, SpellcastingLine } from '../../../domain/engine';
import { refKey, type RefId } from '../../../domain/reference/types';
import type { CharacterRecord } from '../../../domain/character/record';
import type { CompiledContent } from '../../../data/compile';
import { useCharacterRecordStore } from '../../../stores/characterRecordStore';
import { Section } from './ui';
import { bookSpells } from './spellbookRules';

const ORD = ['Cantrips', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];

/** Highest spell level this character can cast with slots (Pact Magic included). */
function maxSlotLevel(sheet: DerivedSheet): number {
  const fromSlots = sheet.spellSlots.reduce((m, n, i) => (n > 0 ? i + 1 : m), 0);
  return Math.max(fromSlots, sheet.pactMagic?.slotLevel ?? 0);
}

/**
 * Pick a class's cantrips and its prepared (or known) spells from the real class list, limited by
 * the counts the engine computed. Cantrips and known spells are stored in `learnedSpells`;
 * prepared spells in `play.preparedSpells` (they change on a long rest). A spellbook class
 * (Wizard) prepares only from the spells in its book.
 */
export function ClassSpells({ record, sheet, line, compiled }: { record: CharacterRecord; sheet: DerivedSheet; line: SpellcastingLine; compiled: CompiledContent }) {
  const update = useCharacterRecordStore(s => s.update);
  const [level, setLevel] = useState(0);
  const [query, setQuery] = useState('');
  const top = maxSlotLevel(sheet);
  const className = line.classRef.name;

  const classSpells = useMemo(() => {
    const byLevel = new Map<number, { ref: RefId; label: string; level: number }[]>();
    for (let l = 0; l <= top; l++) byLevel.set(l, compiled.spellsMatching(`level=${l}|class=${className}`));
    return byLevel;
  }, [compiled, className, top]);

  const inClassList = (ref: RefId, lvl?: number) =>
    [...classSpells.entries()].some(([l, list]) => (lvl === undefined || l === lvl) && list.some(s => refKey(s.ref) === refKey(ref)));
  const cantrips = record.learnedSpells.filter(s => !s.grantedBy && inClassList(s, 0));
  const usesPrepared = line.prepared !== undefined;
  const chosen = usesPrepared
    ? record.play.preparedSpells.filter(s => inClassList(s) && !inClassList(s, 0))
    : record.learnedSpells.filter(s => !s.grantedBy && inClassList(s) && !inClassList(s, 0));
  const limit = level === 0 ? (line.cantrips ?? 0) : (usesPrepared ? line.prepared : line.known) ?? 0;
  const count = level === 0 ? cantrips.length : chosen.length;
  const isOn = (ref: RefId) => (level === 0 ? cantrips : chosen).some(s => refKey(s) === refKey(ref));

  const toggle = (ref: RefId) => {
    const on = isOn(ref);
    if (!on && count >= limit) return;
    void update(record.id, r => {
      const without = <T extends RefId>(list: T[]) => list.filter(s => refKey(s) !== refKey(ref));
      if (level === 0 || !usesPrepared) {
        return { ...r, learnedSpells: on ? without(r.learnedSpells) : [...r.learnedSpells, { name: ref.name, source: ref.source }] };
      }
      return { ...r, play: { ...r.play, preparedSpells: on ? without(r.play.preparedSpells) : [...r.play.preparedSpells, ref] } };
    });
  };

  const book = useMemo(() => (line.spellbook ? bookSpells(record, sheet, line, compiled) : []), [record, sheet, line, compiled]);
  const levels = [...(line.cantrips ? [0] : []), ...Array.from({ length: top }, (_, i) => i + 1)];
  const q = query.trim().toLowerCase();
  const source = line.spellbook && level > 0
    ? book.filter(b => b.level === level).map(b => ({ ref: b.ref, label: b.ref.name, level: b.level }))
    : classSpells.get(level) ?? [];
  const list = source.filter(s => !q || s.label.toLowerCase().includes(q));

  if (!levels.length) return null;
  return (
    <Section title={`${className} spells`} right={
      <span className={`text-xs font-bold ${count > limit ? 'text-[var(--color-bad)]' : 'text-[var(--color-muted)]'}`}>
        {level === 0 ? 'Cantrips' : usesPrepared ? 'Prepared' : 'Known'} {count}/{limit}
      </span>
    }>
      <div className="flex gap-1 overflow-x-auto mb-2">
        {levels.map(l => (
          <button key={l} type="button" onClick={() => setLevel(l)}
            className={`shrink-0 min-h-[36px] rounded-xl px-3 text-xs font-bold ${l === level ? 'bg-[var(--color-gold)] text-[var(--color-gold-on)]' : 'bg-[var(--color-raised)] text-[var(--color-muted)]'}`}>
            {ORD[l]}
          </button>
        ))}
      </div>
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search…"
        className="w-full mb-2 rounded-xl bg-[var(--color-card-inner)] border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-text)]" />
      <ul className="flex flex-col gap-1 max-h-80 overflow-y-auto">
        {list.map(s => {
          const on = isOn(s.ref);
          return (
            <li key={refKey(s.ref)}>
              <button type="button" onClick={() => toggle(s.ref)} disabled={!on && count >= limit} aria-pressed={on}
                className={`w-full min-h-[40px] rounded-xl px-3 text-left text-sm font-semibold border disabled:opacity-40 ${on ? 'bg-[var(--color-gold)] text-[var(--color-gold-on)] border-transparent' : 'bg-[var(--color-raised)] text-[var(--color-text-2)] border-[var(--color-border)]'}`}>
                {s.label} <span className="text-[10px] opacity-60">{s.ref.source}</span>
              </button>
            </li>
          );
        })}
        {!list.length && <li className="text-sm text-[var(--color-muted)]">{line.spellbook && level > 0 ? 'No spells of this level in your spellbook.' : 'No spells.'}</li>}
      </ul>
    </Section>
  );
}
