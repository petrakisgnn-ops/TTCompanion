import { useState } from 'react';
import type { ActiveCharacter } from '../engine/useActiveCharacter';
import { SmallButton } from '../v2/ui';

/** Saves the character sheet as a PDF file. */
export function ExportPdfButton({ ch }: { ch: ActiveCharacter }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const run = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const { exportSheetPdf } = await import('./exportSheetPdf');
      await exportSheetPdf(ch);
    } catch (e) {
      console.error('PDF export failed', e);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SmallButton onClick={() => void run()} disabled={busy}>
      {busy ? 'Making PDF…' : failed ? 'PDF failed, retry' : 'PDF'}
    </SmallButton>
  );
}
