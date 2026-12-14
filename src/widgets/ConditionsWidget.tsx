import { useState } from 'react';
import { CONDITIONS, CONDITION_COLOR } from '../domain/rules/conditions';
import { registerWidget } from './registry';
import type { WidgetProps } from './registry';

function ConditionsWidget({ ch }: WidgetProps) {
  const [showPicker, setShowPicker] = useState(false);
  const conditions = ch.record.play.conditions;
  const exhaustionLevel = conditions.filter(c => c === 'Exhaustion').length;
  const activeNonExhaustion = conditions.filter(c => c !== 'Exhaustion');
  const hasAny = activeNonExhaustion.length > 0 || exhaustionLevel > 0;
  const immune = new Set(ch.sheet.defenses.conditionImmunity.map(d => d.value.toLowerCase()));

  // Exhaustion stacks (one entry per level); other conditions are on/off.
  const add = (c: string) => ch.act.play(p => (c !== 'Exhaustion' && p.conditions.includes(c) ? p : { ...p, conditions: [...p.conditions, c] }));
  const remove = (c: string) => ch.act.play(p => {
    const i = p.conditions.indexOf(c);
    return i < 0 ? p : { ...p, conditions: [...p.conditions.slice(0, i), ...p.conditions.slice(i + 1)] };
  });

  return (
    <div className="p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--color-text-3)] uppercase tracking-wide">Conditions</span>
        <button onClick={() => setShowPicker(v => !v)} className="text-xs text-amber-500 hover:text-amber-400 font-semibold">{showPicker ? 'Done' : '+ Add'}</button>
      </div>

      {hasAny && (
        <div className="flex flex-wrap gap-1.5">
          {activeNonExhaustion.map(cond => (
            <button key={cond} onClick={() => remove(cond)}
              className={`text-xs font-medium px-2.5 py-1 rounded-full flex items-center gap-1 transition-opacity hover:opacity-80 ${CONDITION_COLOR[cond] ?? 'bg-[var(--color-raised)] text-[var(--color-text)]'}`}>
              {cond}<span className="opacity-60 text-[10px]">✕</span>
            </button>
          ))}
          {exhaustionLevel > 0 && (
            <div className={`text-xs font-medium px-2 py-1 rounded-full flex items-center gap-1 ${CONDITION_COLOR['Exhaustion']}`}>
              <button onClick={() => remove('Exhaustion')} className="opacity-70 hover:opacity-100 font-bold leading-none" aria-label="Less exhaustion">−</button>
              <span>Exhaustion {exhaustionLevel}</span>
              <button onClick={() => exhaustionLevel < 6 && add('Exhaustion')} disabled={exhaustionLevel >= 6} className="opacity-70 hover:opacity-100 font-bold leading-none disabled:opacity-30" aria-label="More exhaustion">+</button>
            </div>
          )}
        </div>
      )}

      {!hasAny && !showPicker && <p className="text-xs text-[var(--color-faint)] italic">No active conditions.</p>}

      {showPicker && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {CONDITIONS.filter(c => c !== 'Exhaustion' && !conditions.includes(c)).map(cond => (
            <button key={cond} onClick={() => add(cond)} title={immune.has(cond.toLowerCase()) ? 'Immune' : undefined}
              className={`text-xs font-medium px-2.5 py-1 rounded-full opacity-60 hover:opacity-100 transition-opacity ${CONDITION_COLOR[cond] ?? 'bg-[var(--color-raised)] text-[var(--color-text)]'} ${immune.has(cond.toLowerCase()) ? 'line-through' : ''}`}>
              {cond}
            </button>
          ))}
          {exhaustionLevel < 6 && (
            <button onClick={() => add('Exhaustion')} className={`text-xs font-medium px-2.5 py-1 rounded-full opacity-60 hover:opacity-100 transition-opacity ${CONDITION_COLOR['Exhaustion']}`}>
              Exhaustion{exhaustionLevel > 0 ? ` (${exhaustionLevel + 1})` : ''}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

registerWidget({ typeId: 'conditions', label: 'Conditions', icon: 'sick', defaultConfig: {}, defaultSpan: 2, component: ConditionsWidget });
