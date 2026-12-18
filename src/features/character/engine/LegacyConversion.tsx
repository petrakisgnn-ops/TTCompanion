import { useEffect, useState } from 'react';
import { convertLegacyDatabase, type ConversionReport } from './legacyConversionRules';

/**
 * Renders nothing until it has news: on startup, converts any classic characters to the rules
 * engine once (idempotent — already-converted ones are skipped) and says what happened.
 */
export function LegacyConversion() {
  const [report, setReport] = useState<ConversionReport | null>(null);
  useEffect(() => {
    let cancelled = false;
    convertLegacyDatabase().then(
      r => { if (!cancelled && (r.converted.length || r.failed.length)) setReport(r); },
      (e: unknown) => { if (!cancelled) setReport({ converted: [], failed: [{ name: 'Classic characters', error: String(e) }] }); },
    );
    return () => { cancelled = true; };
  }, []);
  if (!report) return null;
  return (
    <div role="status" className="fixed bottom-24 left-4 right-4 z-50 rounded-xl border border-[var(--color-border)] bg-[var(--color-raised)] px-4 py-3 shadow-xl">
      {report.converted.length > 0 && (
        <p className="text-sm text-[var(--color-text-2)]">
          Converted {report.converted.length} character{report.converted.length > 1 ? 's' : ''} to the new rules system
          ({report.converted.map(r => r.name).join(', ')}). Open each to review its notes and open choices.
        </p>
      )}
      {report.failed.length > 0 && (
        <p className="text-sm text-[var(--color-bad)]">Couldn't convert: {report.failed.map(f => f.name).join(', ')}. The original data is kept.</p>
      )}
      <button type="button" onClick={() => setReport(null)} className="mt-1 text-xs font-bold text-[var(--color-gold-lt)]">OK</button>
    </div>
  );
}
