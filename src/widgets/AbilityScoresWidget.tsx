import { ABILITIES } from '../domain/engine';
import { registerWidget } from './registry';
import type { WidgetProps } from './registry';

function AbilityScoresWidget({ ch }: WidgetProps) {
  return (
    <div className="grid grid-cols-6 gap-1 p-3">
      {ABILITIES.map(k => {
        const { value, mod } = ch.sheet.abilities[k];
        return (
          <div key={k} className="flex flex-col items-center py-2 bg-[var(--color-card-inner)] rounded-lg">
            <span className="text-amber-500 font-bold text-xs leading-none">{k.toUpperCase()}</span>
            <span className="text-base font-bold leading-tight mt-1">{value}</span>
            <span className="text-[var(--color-text-3)] text-xs">{mod >= 0 ? '+' : ''}{mod}</span>
          </div>
        );
      })}
    </div>
  );
}

registerWidget({ typeId: 'ability-scores', label: 'Ability Scores', icon: 'psychology', defaultConfig: {}, defaultSpan: 2, component: AbilityScoresWidget });
