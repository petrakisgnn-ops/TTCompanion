import { useState } from 'react';
import type { ManualEffect } from '../../../domain/engine';
import type { CharacterRecord } from '../../../domain/character/record';
import { useCharacterRecordStore } from '../../../stores/characterRecordStore';
import { Sheet } from '../../../ui/Sheet';
import { SmallButton } from './ui';

/** A manual max-HP change (curse, blessing, rolled HP) stored as an `hpMax` override. */
const isHpAdjustment = (o: ManualEffect) => o.effect.kind === 'modifier' && o.effect.target === 'hpMax' && typeof o.effect.value === 'number';
const amountOf = (o: ManualEffect) => (o.effect.kind === 'modifier' && typeof o.effect.value === 'number' ? o.effect.value : 0);
const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

/** Button on the HP panel that opens a sheet to add or remove max-HP adjustments. */
export function MaxHpAdjustments({ record }: { record: CharacterRecord }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const overrides = record.build.overrides ?? [];
  const adjustments = overrides.map((o, i) => ({ o, i })).filter(x => isHpAdjustment(x.o));
  const total = adjustments.reduce((n, x) => n + amountOf(x.o), 0);
  const n = Number(amount);
  const valid = amount.trim() !== '' && Number.isInteger(n) && n !== 0;

  const save = (next: ManualEffect[]) => void useCharacterRecordStore.getState().setOverrides(record.id, next);
  const add = () => {
    if (!valid) return;
    save([...overrides, { label: reason.trim() || (n > 0 ? 'Max HP increase' : 'Max HP reduction'), effect: { kind: 'modifier', target: 'hpMax', value: n } }]);
    setAmount(''); setReason('');
  };

  return (
    <>
      <SmallButton onClick={() => setOpen(true)}>{total ? `Max HP ${signed(total)}` : 'Adjust max'}</SmallButton>
      {open && (
        <Sheet icon="favorite" title="Adjust max HP" onClose={() => setOpen(false)} maxHeight="70vh">
          <p className="text-sm text-[var(--color-muted)] mb-3">
            For curses, blessings or anything else that changes your hit point maximum. Use a negative number to lower it.
          </p>
          {adjustments.length > 0 && (
            <ul className="flex flex-col gap-1.5 mb-4">
              {adjustments.map(({ o, i }) => (
                <li key={i} className="flex items-center gap-2 rounded-xl bg-[var(--color-raised)] border border-[var(--color-border)] px-3 py-2">
                  <span className={`font-mono font-bold w-12 ${amountOf(o) < 0 ? 'text-[var(--color-bad)]' : 'text-[var(--color-good)]'}`}>{signed(amountOf(o))}</span>
                  <span className="flex-1 text-sm text-[var(--color-text-2)]">{o.label}</span>
                  <button type="button" aria-label={`Remove ${o.label}`} onClick={() => save(overrides.filter((_, j) => j !== i))}
                    className="w-9 h-9 flex items-center justify-center text-[var(--color-muted)]"><span className="msym" style={{ fontSize: 18 }}>close</span></button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-1.5">
            <input inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d-]/g, '').replace(/(?!^)-/g, ''))} placeholder="±0" aria-label="Max HP change"
              className="w-20 rounded-xl bg-[var(--color-card-inner)] border border-[var(--color-border)] px-2 text-center font-mono text-[var(--color-text)]" />
            <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason (e.g. Curse of the Hag)" aria-label="Reason"
              className="flex-1 min-w-0 rounded-xl bg-[var(--color-card-inner)] border border-[var(--color-border)] px-3 text-sm text-[var(--color-text)]" />
            <SmallButton tone="gold" disabled={!valid} onClick={add}>Add</SmallButton>
          </div>
        </Sheet>
      )}
    </>
  );
}
