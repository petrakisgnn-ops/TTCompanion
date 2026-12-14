import type { ReactNode } from 'react';

/** Small presentational pieces shared by the v2 character screens. */

export function PageHeader({ icon, title, subtitle, onBack, right }: {
  icon: string; title: string; subtitle?: string; onBack?: () => void; right?: ReactNode;
}) {
  return (
    <div className="sticky top-0 z-10 bg-[var(--color-app)] border-b border-[var(--color-border)] px-3 py-2.5 flex items-center gap-2">
      {onBack && (
        <button type="button" aria-label="Back" onClick={onBack} className="w-10 h-10 flex items-center justify-center text-[var(--color-muted)]">
          <span className="msym" style={{ fontSize: 22 }}>arrow_back</span>
        </button>
      )}
      <span className="msym text-[var(--color-gold-lt)]" style={{ fontSize: 22 }}>{icon}</span>
      <div className="flex-1 min-w-0">
        <h1 className="text-lg font-extrabold text-[var(--color-text)] truncate leading-tight">{title}</h1>
        {subtitle && <p className="text-xs text-[var(--color-muted)] truncate">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`min-h-[40px] rounded-xl px-3 text-sm font-semibold border ${on ? 'bg-[var(--color-gold)] text-[var(--color-gold-on)] border-transparent' : 'bg-[var(--color-raised)] text-[var(--color-text-2)] border-[var(--color-border)]'}`}>
      {children}
    </button>
  );
}

export function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] p-3">
      <header className="flex items-center mb-2">
        <h2 className="flex-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">{title}</h2>
        {right}
      </header>
      {children}
    </section>
  );
}

export function StatBox({ label, value, hint, onClick }: { label: string; value: ReactNode; hint?: string; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick}
      className="flex flex-col items-center justify-center rounded-xl bg-[var(--color-raised)] border border-[var(--color-border)] py-2 min-h-[56px]">
      <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--color-faint)]">{label}</span>
      <span className="font-mono text-lg font-bold text-[var(--color-text)] leading-tight">{value}</span>
      {hint && <span className="text-[10px] text-[var(--color-muted)] truncate max-w-full px-1">{hint}</span>}
    </Tag>
  );
}

export function SmallButton({ onClick, children, tone = 'plain', disabled }: { onClick: () => void; children: ReactNode; tone?: 'plain' | 'gold' | 'bad'; disabled?: boolean }) {
  const cls = tone === 'gold' ? 'bg-[var(--color-gold)] text-[var(--color-gold-on)]'
    : tone === 'bad' ? 'bg-[var(--color-raised)] text-[var(--color-bad)]'
    : 'bg-[var(--color-raised)] text-[var(--color-text-2)]';
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      className={`min-h-[40px] rounded-xl px-3 text-sm font-bold border border-[var(--color-border)] disabled:opacity-40 ${cls}`}>
      {children}
    </button>
  );
}
