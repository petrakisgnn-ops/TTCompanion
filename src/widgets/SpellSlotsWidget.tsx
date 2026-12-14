import { registerWidget } from './registry';
import type { WidgetProps } from './registry';

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];

function Pips({ max, remaining, label, onSpend, onRestore }: { max: number; remaining: number; label: string; onSpend: () => void; onRestore: () => void }) {
  return (
    <div className="flex items-center gap-2 py-1.5">
      <span className="text-xs text-[var(--color-text-3)] w-12 shrink-0">{label}</span>
      <div className="flex gap-1 flex-wrap flex-1">
        {Array.from({ length: max }).map((_, i) => {
          const filled = i < remaining;
          return (
            <button key={i} onClick={filled ? onSpend : onRestore} aria-label={filled ? `Use a ${label} slot` : `Restore a ${label} slot`}
              className={`w-6 h-6 rounded border-2 transition-colors ${filled ? 'bg-violet-500 border-violet-500' : 'bg-transparent border-[var(--color-border)] hover:border-violet-500'}`} />
          );
        })}
      </div>
      <span className="text-xs text-[var(--color-muted)] shrink-0">{remaining}/{max}</span>
    </div>
  );
}

function SpellSlotsWidget({ ch }: WidgetProps) {
  const { slots, pact } = ch.view;
  if (slots.length === 0 && !pact) {
    return <div className="p-3 flex items-center justify-center min-h-[3rem]"><p className="text-xs text-[var(--color-faint)] italic">No spell slots.</p></div>;
  }
  return (
    <div className="px-3 pt-2 pb-1 divide-y divide-[var(--color-border)]">
      {slots.map(s => (
        <Pips key={s.level} max={s.max} remaining={s.remaining} label={ORDINALS[s.level - 1]}
          onSpend={() => ch.act.spendSlot(s.level)} onRestore={() => ch.act.restoreSlot(s.level)} />
      ))}
      {pact && (
        <Pips max={pact.slots} remaining={pact.remaining} label={`Pact ${ORDINALS[pact.slotLevel - 1]}`}
          onSpend={ch.act.spendPactSlot} onRestore={ch.act.restorePactSlot} />
      )}
    </div>
  );
}

registerWidget({ typeId: 'spell-slots', label: 'Spell Slots', icon: 'magic_button', defaultConfig: {}, defaultSpan: 2, component: SpellSlotsWidget });
