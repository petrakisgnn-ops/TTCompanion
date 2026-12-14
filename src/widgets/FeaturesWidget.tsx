import { CollapsibleFeature } from '../ui/CollapsibleFeature';
import { registerWidget } from './registry';
import type { WidgetProps } from './registry';

const GROUPS: [string, string][] = [
  ['species', 'Species'], ['lineage', 'Lineage'], ['background', 'Background'], ['class', 'Class'],
  ['subclass', 'Subclass'], ['feat', 'Feats'], ['optional', 'Class options'],
];

/** Every active feature with text, grouped by where it comes from. Hidden ones (by instance id) are skipped. */
function FeaturesWidget({ ch }: WidgetProps) {
  const hidden = new Set(ch.record.hiddenFeatures ?? []);
  const shown = ch.sheet.features.filter(f => f.entries?.length && !hidden.has(f.instanceId));
  const groups = GROUPS.map(([kind, title]) => ({ title, features: shown.filter(f => f.origin.kind === kind) })).filter(g => g.features.length);

  if (!groups.length) return <div className="p-3"><p className="text-xs text-[var(--color-faint)] py-2 text-center">No features yet.</p></div>;
  return (
    <div className="p-3 space-y-3">
      {groups.map(g => (
        <div key={g.title} className="space-y-1.5">
          <p className="text-[10px] font-semibold text-[var(--color-muted)] uppercase tracking-wide">{g.title}</p>
          <div className="space-y-1.5">
            {g.features.map(f => <CollapsibleFeature key={f.instanceId} title={f.name} badge={f.origin.ref.name !== f.name ? f.origin.ref.name : undefined} entries={f.entries ?? []} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

registerWidget({ typeId: 'features', label: 'Features', icon: 'auto_stories', defaultConfig: {}, defaultSpan: 2, component: FeaturesWidget });
