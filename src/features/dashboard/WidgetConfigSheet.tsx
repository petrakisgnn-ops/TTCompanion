import { useState } from 'react';
import type { WidgetInstance } from '../../domain/widgets/types';
import type { ActiveCharacter } from '../character/engine/useActiveCharacter';
import type { ResourceTrackerConfig } from '../../widgets/ResourceTrackerWidget';

interface WidgetConfigSheetProps {
  instance: WidgetInstance;
  ch: ActiveCharacter;
  onSave: (id: string, config: unknown) => void;
  onClose: () => void;
}

function ResourceTrackerConfigPanel({
  instance,
  ch,
  onSave,
  onClose,
}: WidgetConfigSheetProps) {
  const config = instance.config as ResourceTrackerConfig;
  const [resourceId, setResourceId] = useState(config.resourceId);

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wide">
          Resource
        </label>
        {ch.view.resources.length === 0 ? (
          <p className="text-sm text-[var(--color-faint)]">No resources on this character.</p>
        ) : (
          <div className="space-y-1">
            {ch.view.resources.map(r => (
              <button
                key={r.id}
                onClick={() => setResourceId(r.id)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-left transition-colors ${
                  resourceId === r.id
                    ? 'bg-amber-500/20 border border-amber-500/40'
                    : 'bg-[var(--color-raised)]'
                }`}
              >
                <span className="text-sm font-medium">{r.label}</span>
                <span className="text-xs text-[var(--color-faint)]">
                  {r.remaining}/{r.max} · {r.recharge === 'shortRest' ? 'SR' : 'LR'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex gap-2 pt-2">
        <button
          onClick={onClose}
          className="flex-1 py-2.5 text-sm text-[var(--color-muted)] hover:text-[var(--color-text)] border border-[var(--color-border)] rounded-xl"
        >
          Cancel
        </button>
        <button
          onClick={() => { onSave(instance.id, { resourceId } satisfies ResourceTrackerConfig); onClose(); }}
          disabled={!resourceId}
          className="flex-1 py-2.5 text-sm font-semibold bg-amber-500 text-slate-900 rounded-xl hover:bg-amber-400 disabled:opacity-40"
        >
          Save
        </button>
      </div>
    </div>
  );
}

const CONFIG_PANELS: Record<
  string,
  (props: WidgetConfigSheetProps) => React.ReactElement | null
> = {
  'resource-tracker': (props) => <ResourceTrackerConfigPanel {...props} />,
};

export function WidgetConfigSheet(props: WidgetConfigSheetProps) {
  const { instance, onClose } = props;
  const Panel = CONFIG_PANELS[instance.type];

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/60"
        onClick={onClose}
      />

      {/* Bottom sheet */}
      <div className="fixed bottom-0 left-0 right-0 z-50 bg-[var(--color-card)] rounded-t-2xl p-5 space-y-4 safe-area-bottom">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-base">Widget Settings</h2>
          <button onClick={onClose} className="text-[var(--color-muted)] hover:text-[var(--color-text)] text-sm">✕</button>
        </div>

        {Panel ? (
          <Panel {...props} />
        ) : (
          <p className="text-sm text-[var(--color-faint)] text-center py-4">No settings for this widget.</p>
        )}
      </div>
    </>
  );
}
