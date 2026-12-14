import { ABILITIES } from '../domain/engine';
import { registerWidget } from './registry';
import type { WidgetProps } from './registry';

function SavingThrowsWidget({ ch }: WidgetProps) {
  return (
    <div className="p-3 space-y-1">
      <p className="text-xs font-semibold text-[var(--color-text-3)] uppercase tracking-wide mb-2">Saving Throws</p>
      <div className="grid grid-cols-3 gap-1.5">
        {ABILITIES.map(key => {
          const save = ch.sheet.saves[key];
          const proficient = save.level !== 'none';
          return (
            <div key={key} className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 ${proficient ? 'bg-amber-500/10' : 'bg-[var(--color-card-inner)]'}`}>
              <span className={`w-2 h-2 rounded-full shrink-0 ${proficient ? 'bg-amber-500' : 'border border-[var(--color-border)]'}`} />
              <span className="text-xs text-[var(--color-text-3)] w-7">{key.toUpperCase()}</span>
              <span className={`text-sm font-bold ml-auto ${proficient ? 'text-amber-400' : ''}`}>{save.bonus >= 0 ? '+' : ''}{save.bonus}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

registerWidget({ typeId: 'saving-throws', label: 'Saving Throws', icon: 'security', defaultConfig: {}, defaultSpan: 2, component: SavingThrowsWidget });
