import { useState } from 'react';
import { Sheet } from '../ui/Sheet';
import { registerWidget } from './registry';
import type { WidgetProps } from './registry';

function HpTrackerWidget({ ch }: WidgetProps) {
  const { view, record } = ch;
  const [inputVal, setInputVal] = useState('');
  const [mode, setMode] = useState<'heal' | 'damage'>('damage');
  const [showShortRest, setShowShortRest] = useState(false);
  const [editMax, setEditMax] = useState(false);

  const current = view.hpCurrent;
  const max = view.maxHp;
  const temp = view.hpTemp;
  const maxModifier = record.play.maxHpModifier ?? 0;
  const pct = max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : 0;
  const barColor = pct > 60 ? 'bg-emerald-500' : pct > 25 ? 'bg-amber-500' : 'bg-red-500';

  const apply = () => {
    const n = parseInt(inputVal, 10);
    if (isNaN(n) || n <= 0) return;
    if (mode === 'heal') ch.act.heal(n); else ch.act.damage(n);
    setInputVal('');
  };

  return (
    <div className="space-y-2 p-3">
      <div className="flex items-end justify-between">
        <div>
          <span className="text-3xl font-bold">{current}</span>
          <button onClick={() => setEditMax(true)} className="underline decoration-dotted underline-offset-4 decoration-[var(--color-faint)]" aria-label="Edit max HP">
            <span className={maxModifier > 0 ? 'text-emerald-400' : maxModifier < 0 ? 'text-red-400' : 'text-[var(--color-text-3)]'}>/{max}</span>
          </button>
          {temp > 0 && <span className="ml-1.5 text-sky-400 text-sm">+{temp}t</span>}
        </div>
        <div className="text-right">
          <span className="text-xs text-[var(--color-muted)] uppercase tracking-wide font-semibold block">HP</span>
          <span className="text-xs text-[var(--color-faint)]">{view.hitDiceRemaining}/{view.hitDiceTotal} HD</span>
        </div>
      </div>

      {maxModifier !== 0 && (
        <p className="text-xs truncate">
          <span className={maxModifier > 0 ? 'text-emerald-400' : 'text-red-400'}>{maxModifier > 0 ? `+${maxModifier}` : maxModifier} max</span>
          {record.play.maxHpModifierNote && <span className="text-[var(--color-faint)]"> · {record.play.maxHpModifierNote}</span>}
        </p>
      )}

      <div className="h-1.5 bg-[var(--color-raised)] rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
      </div>

      <div className="flex gap-1">
        {[-5, -1, 1, 5].map(n => (
          <button key={n} onClick={() => (n > 0 ? ch.act.heal(n) : ch.act.damage(-n))}
            className="flex-1 py-2 rounded-lg bg-[var(--color-raised)] text-xs font-semibold hover:bg-[var(--color-card-inner)] active:scale-95 transition-all">
            {n > 0 ? `+${n}` : n}
          </button>
        ))}
      </div>

      <div className="flex gap-1.5">
        <div className="flex rounded-lg overflow-hidden border border-[var(--color-border)] shrink-0">
          {(['damage', 'heal'] as const).map(m => (
            <button key={m} onClick={() => setMode(m)}
              className={`px-2.5 py-1.5 text-xs font-semibold transition-colors ${mode === m ? (m === 'damage' ? 'bg-red-500/30 text-red-400' : 'bg-emerald-500/30 text-emerald-400') : 'text-[var(--color-muted)]'}`}>
              {m === 'damage' ? 'Dmg' : 'Heal'}
            </button>
          ))}
        </div>
        <input type="number" min={1} value={inputVal} onChange={e => setInputVal(e.target.value)} onKeyDown={e => e.key === 'Enter' && apply()} placeholder="0" aria-label="HP amount"
          className="flex-1 min-w-0 bg-[var(--color-raised)] rounded-lg px-2 py-1.5 text-sm text-center outline-none focus:ring-1 focus:ring-amber-500 placeholder:text-[var(--color-faint)]" />
        <button onClick={apply} className="px-3 py-1.5 rounded-lg bg-[var(--color-raised)] text-sm font-semibold hover:bg-[var(--color-card-inner)]">Go</button>
      </div>

      {editMax && <MaxHpModifierSheet ch={ch} onClose={() => setEditMax(false)} />}

      {showShortRest ? (
        <ShortRestPanel ch={ch} onDone={() => setShowShortRest(false)} />
      ) : (
        <div className="flex gap-2 pt-0.5">
          <button onClick={() => setShowShortRest(true)} className="flex-1 text-xs text-[var(--color-text-3)] py-1.5 rounded-lg bg-[var(--color-card-inner)]">Short Rest</button>
          <button onClick={ch.act.longRest} className="flex-1 text-xs text-amber-400 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 transition-colors">Long Rest</button>
        </div>
      )}
    </div>
  );
}

/** Spend Hit Dice (roll them yourself, enter the total), then finish the rest. */
function ShortRestPanel({ ch, onDone }: { ch: WidgetProps['ch']; onDone: () => void }) {
  const [roll, setRoll] = useState('');
  const n = parseInt(roll, 10);
  return (
    <div className="rounded-lg bg-[var(--color-card-inner)] p-2 space-y-2">
      <p className="text-xs text-[var(--color-muted)]">Hit dice left: {ch.view.hitDiceRemaining}. Roll one, add CON ({ch.sheet.abilities.con.mod >= 0 ? '+' : ''}{ch.sheet.abilities.con.mod}), enter the total.</p>
      <div className="flex gap-1.5">
        <input type="number" min={1} value={roll} onChange={e => setRoll(e.target.value)} placeholder="HP" aria-label="Hit die total"
          className="w-16 bg-[var(--color-raised)] rounded-lg px-2 py-1.5 text-sm text-center outline-none" />
        <button disabled={isNaN(n) || n < 1 || ch.view.hitDiceRemaining === 0} onClick={() => { ch.act.spendHitDie(n); setRoll(''); }}
          className="flex-1 py-1.5 rounded-lg bg-[var(--color-raised)] text-xs font-semibold disabled:opacity-40">Spend hit die</button>
        <button onClick={() => { ch.act.shortRest(); onDone(); }} className="flex-1 py-1.5 rounded-lg bg-amber-500/20 text-amber-400 text-xs font-bold">Finish rest</button>
      </div>
    </div>
  );
}

/** Temporary max-HP change (Aid, a curse) with a note. 0 clears it. */
function MaxHpModifierSheet({ ch, onClose }: { ch: WidgetProps['ch']; onClose: () => void }) {
  const [mod, setMod] = useState(String(ch.record.play.maxHpModifier ?? 0));
  const [note, setNote] = useState(ch.record.play.maxHpModifierNote ?? '');
  const save = () => {
    const m = parseInt(mod, 10) || 0;
    ch.act.play(p => ({ ...p, maxHpModifier: m || undefined, maxHpModifierNote: m ? note.trim() || undefined : undefined }));
    onClose();
  };
  return (
    <Sheet icon="favorite" title="Max HP" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm text-[var(--color-muted)]">Base maximum {ch.sheet.hpMax.value} (from your levels, CON and features).</p>
        <label className="block text-xs font-bold text-[var(--color-muted)]">Temporary change (Aid +5, a curse −10)
          <input type="number" value={mod} onChange={e => setMod(e.target.value)} className="mt-1 w-full bg-[var(--color-raised)] rounded-lg px-3 py-2 text-sm" />
        </label>
        <label className="block text-xs font-bold text-[var(--color-muted)]">Note
          <input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Aid (2nd level)" className="mt-1 w-full bg-[var(--color-raised)] rounded-lg px-3 py-2 text-sm" />
        </label>
        <button onClick={save} className="w-full py-2.5 rounded-xl bg-[var(--color-gold)] text-[var(--color-gold-on)] font-bold">Save</button>
      </div>
    </Sheet>
  );
}

registerWidget({ typeId: 'hp-tracker', label: 'HP Tracker', icon: 'favorite', defaultConfig: {}, defaultSpan: 2, component: HpTrackerWidget });
