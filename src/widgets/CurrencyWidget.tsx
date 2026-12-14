import { registerWidget } from './registry';
import type { WidgetProps } from './registry';
import type { Currency } from '../domain/character/types';

const COINS: { key: keyof Currency; label: string; color: string }[] = [
  { key: 'pp', label: 'PP', color: 'text-[var(--color-text-2)]' },
  { key: 'gp', label: 'GP', color: 'text-amber-400' },
  { key: 'ep', label: 'EP', color: 'text-[var(--color-text-3)]' },
  { key: 'sp', label: 'SP', color: 'text-[var(--color-text-2)]' },
  { key: 'cp', label: 'CP', color: 'text-orange-400' },
];

function CurrencyWidget({ ch }: WidgetProps) {
  const currency = ch.record.play.currency;
  const adjust = (key: keyof Currency, delta: number) =>
    ch.act.play(p => ({ ...p, currency: { ...p.currency, [key]: Math.max(0, (p.currency[key] ?? 0) + delta) } }));

  return (
    <div className="grid grid-cols-5 gap-1 p-3">
      {COINS.map(({ key, label, color }) => (
        <div key={key} className="flex flex-col items-center gap-1">
          <span className={`text-[11px] font-semibold ${color}`}>{label}</span>
          <span className="text-base font-bold leading-none">{currency[key] ?? 0}</span>
          <div className="flex gap-0.5 mt-0.5">
            <button onClick={() => adjust(key, 1)} aria-label={`Add ${label}`} className="w-6 h-6 rounded bg-[var(--color-raised)] text-sm font-bold active:scale-95 transition-all leading-none">+</button>
            <button onClick={() => adjust(key, -1)} aria-label={`Remove ${label}`} className="w-6 h-6 rounded bg-[var(--color-raised)] text-sm font-bold active:scale-95 transition-all leading-none">−</button>
          </div>
        </div>
      ))}
    </div>
  );
}

registerWidget({ typeId: 'currency', label: 'Currency', icon: 'toll', defaultConfig: {}, defaultSpan: 2, component: CurrencyWidget });
