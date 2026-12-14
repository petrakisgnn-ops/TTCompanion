import { registerWidget } from './registry';
import type { WidgetProps } from './registry';

function PassivePerceptionWidget({ ch }: WidgetProps) {
  const level = ch.sheet.skills.Perception.level;
  return (
    <div className="flex flex-col items-center justify-center p-4 gap-1">
      <span className="text-4xl font-bold">{ch.sheet.passivePerception}</span>
      <span className="text-xs text-[var(--color-muted)] uppercase tracking-wide font-semibold">Passive Perception</span>
      {(level === 'proficient' || level === 'expertise') && (
        <span className="text-xs text-amber-500 mt-0.5">{level === 'expertise' ? 'Expertise' : 'Proficient'}</span>
      )}
    </div>
  );
}

registerWidget({ typeId: 'passive-perception', label: 'Passive Perception', icon: 'visibility', defaultConfig: {}, defaultSpan: 1, component: PassivePerceptionWidget });
