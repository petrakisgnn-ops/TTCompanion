import { registerWidget } from './registry';
import type { WidgetProps } from './registry';

const fmt = (n: number) => (n >= 0 ? `+${n}` : String(n));

/** AC, initiative, speed and PB straight from the engine (armor, Unarmored Defense, Alert, feats… included). */
function CombatStatsWidget({ ch }: WidgetProps) {
  const s = ch.sheet;
  const stats = [
    { label: 'AC', value: String(s.ac.value), hint: s.ac.formula },
    { label: 'Initiative', value: fmt(s.initiative.value) },
    { label: 'Speed', value: `${s.speed.walk?.value ?? 30} ft` },
    { label: 'Prof Bonus', value: fmt(s.proficiencyBonus) },
  ];
  return (
    <div className="grid grid-cols-4 gap-2 p-3">
      {stats.map(st => (
        <div key={st.label} className="bg-[var(--color-card-inner)] rounded-xl flex flex-col items-center py-2.5 gap-0.5" title={st.hint}>
          <span className="text-lg font-bold leading-none">{st.value}</span>
          <span className="text-xs text-[var(--color-muted)] text-center leading-tight mt-1">{st.label}</span>
        </div>
      ))}
    </div>
  );
}

registerWidget({ typeId: 'combat-stats', label: 'Combat Stats', icon: 'shield', defaultConfig: {}, defaultSpan: 2, component: CombatStatsWidget });
