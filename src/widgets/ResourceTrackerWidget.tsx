import { registerWidget } from './registry';
import type { WidgetProps } from './registry';

export interface ResourceTrackerConfig {
  resourceId: string;
}

function ResourceTrackerWidget({ instance, ch }: WidgetProps) {
  const config = instance.config as ResourceTrackerConfig;
  const resource = ch.view.resources.find(r => r.id === config.resourceId);

  if (!resource) {
    return <div className="p-3 text-[var(--color-faint)] text-xs text-center">Not available at this level</div>;
  }

  // Large pools (Lay on Hands, up to 100) get a stepper instead of one pip per point.
  const isLargePool = resource.max > 20;
  const recharge = resource.recharge === 'shortRest' ? 'short rest' : resource.recharge === 'longRest' ? 'long rest' : resource.recharge;

  return (
    <div className="p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold leading-tight">{resource.label}</span>
        <span className="text-xs text-[var(--color-muted)]">{resource.remaining}/{resource.max}</span>
      </div>
      {isLargePool ? (
        <div className="flex items-center justify-center gap-3">
          <button onClick={() => ch.act.spendResource(resource.id)} disabled={resource.remaining <= 0} aria-label={`Use ${resource.label}`}
            className="w-9 h-9 rounded-lg bg-[var(--color-raised)] font-bold text-lg disabled:opacity-30 flex items-center justify-center">−</button>
          <span className="text-xl font-bold w-16 text-center">{resource.remaining}</span>
          <button onClick={() => ch.act.restoreResource(resource.id)} disabled={resource.remaining >= resource.max} aria-label={`Restore ${resource.label}`}
            className="w-9 h-9 rounded-lg bg-[var(--color-raised)] font-bold text-lg disabled:opacity-30 flex items-center justify-center">+</button>
        </div>
      ) : (
        <div className="flex gap-1.5 flex-wrap">
          {Array.from({ length: resource.max }).map((_, i) => {
            const filled = i < resource.remaining;
            return (
              <button key={i} aria-label={filled ? `Use ${resource.label}` : `Restore ${resource.label}`}
                onClick={() => (filled ? ch.act.spendResource(resource.id) : ch.act.restoreResource(resource.id))}
                className={`w-7 h-7 rounded-md border-2 transition-colors ${filled ? 'bg-amber-500 border-amber-500' : 'border-[var(--color-border)] hover:border-amber-600'}`} />
            );
          })}
        </div>
      )}
      <p className="text-xs text-[var(--color-faint)]">
        Resets on {recharge}{resource.shortRestRegain ? ` · +${resource.shortRestRegain} on short rest` : ''}
      </p>
    </div>
  );
}

registerWidget({
  typeId: 'resource-tracker', label: 'Resource Tracker', icon: 'bolt',
  defaultConfig: { resourceId: '' } satisfies ResourceTrackerConfig, defaultSpan: 1, hasConfig: true, component: ResourceTrackerWidget,
});
