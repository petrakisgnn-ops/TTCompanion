import type { ProficiencyLevel } from '../domain/engine';
import { registerWidget } from './registry';
import type { WidgetProps } from './registry';

const DOT: Record<ProficiencyLevel, string> = {
  none: 'border border-[var(--color-border)]',
  half: 'border-2 border-amber-500',
  proficient: 'bg-amber-500',
  expertise: 'bg-amber-300 ring-2 ring-amber-500',
};

function SkillsWidget({ ch }: WidgetProps) {
  // Sort by bonus descending, then alphabetically.
  const skills = Object.entries(ch.sheet.skills)
    .map(([name, s]) => ({ name, ...s }))
    .sort((a, b) => b.bonus - a.bonus || a.name.localeCompare(b.name));

  return (
    <div className="p-3">
      <p className="text-xs font-semibold text-[var(--color-text-3)] uppercase tracking-wide mb-2">Skills</p>
      <div className="space-y-0.5">
        {skills.map(({ name, ability, bonus, level }) => {
          const strong = level === 'proficient' || level === 'expertise';
          return (
            <div key={name} className="flex items-center gap-2 py-0.5">
              <span className={`w-2 h-2 rounded-full shrink-0 ${DOT[level]}`} title={level} />
              <span className="flex-1 text-xs text-[var(--color-text-2)] truncate">{name}</span>
              <span className="text-xs text-[var(--color-muted)] w-6 text-center">{ability.toUpperCase()}</span>
              <span className={`text-xs font-bold w-7 text-right ${strong ? 'text-amber-400' : 'text-[var(--color-text-3)]'}`}>{bonus >= 0 ? '+' : ''}{bonus}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

registerWidget({ typeId: 'skills', label: 'Skills', icon: 'school', defaultConfig: {}, defaultSpan: 2, component: SkillsWidget });
