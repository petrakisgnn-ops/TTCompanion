import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCharacterRecordStore } from '../../stores/characterRecordStore';
import type { CharacterRecord } from '../../domain/character/record';
import type { Character } from '../../domain/character/types';
import { RecordList } from './v2/RecordList';
import { convertCharacters } from './engine/legacyConversionRules';

interface ExportFile { version: 2; records: CharacterRecord[] }

/**
 * Reads an export: the current format ({ version: 2, records }) or a classic one
 * ({ version: 1, characters } or a bare array), which is converted on the way in.
 */
async function parseImport(json: string, existing: CharacterRecord[]): Promise<{ records: CharacterRecord[]; converted: number }> {
  const parsed = JSON.parse(json) as Partial<ExportFile> & { characters?: Character[] } | Character[];
  if (!Array.isArray(parsed) && parsed.version === 2 && Array.isArray(parsed.records)) {
    return { records: parsed.records.filter(r => r?.schema === 2), converted: 0 };
  }
  const classic = Array.isArray(parsed) ? parsed : parsed.characters ?? [];
  const report = await convertCharacters(classic, existing);
  return { records: report.converted, converted: report.converted.length };
}

export function CharacterListPage() {
  const navigate = useNavigate();
  const { records, loaded, load, add } = useCharacterRecordStore();
  const importRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);

  useEffect(() => { if (!loaded) void load(); }, [loaded, load]);

  const handleExport = () => {
    const file: ExportFile = { version: 2, records };
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dnd-characters-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { records: incoming, converted } = await parseImport(await file.text(), records);
      for (const r of incoming) await add(r); // same id = replaced by the imported copy
      setMessage({ text: `Imported ${incoming.length} character${incoming.length !== 1 ? 's' : ''}${converted ? ` (${converted} converted from the classic format)` : ''}.` });
    } catch {
      setMessage({ text: 'Invalid file — could not import characters.', bad: true });
    }
  };

  const linkStyle = { fontSize: 12, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' } as const;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', paddingBottom: 80 }}>
      <div style={{ position: 'sticky', top: 0, zIndex: 10, background: 'var(--color-app)', borderBottom: '1px solid var(--color-border)', padding: '10px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="msym" style={{ fontSize: 22, color: '#d08c4a' }}>groups</span>
          <h1 style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-text)', letterSpacing: '-.01em', flex: 1 }}>Party</h1>
          <button onClick={() => void navigate('/characters/new')} style={{
            display: 'flex', alignItems: 'center', gap: 5, background: '#b87333', color: '#1a1206', fontWeight: 700, fontSize: 13,
            padding: '9px 16px', borderRadius: 12, border: 'none', cursor: 'pointer', fontFamily: 'inherit',
          }}>
            <span className="msym" style={{ fontSize: 17 }}>add</span>New
          </button>
        </div>
        <div style={{ display: 'flex', gap: 14, marginTop: 8 }}>
          <button onClick={handleExport} disabled={records.length === 0} style={{ ...linkStyle, color: 'var(--color-muted)', opacity: records.length === 0 ? 0.3 : 1 }}>Export JSON</button>
          <button onClick={() => importRef.current?.click()} style={{ ...linkStyle, color: '#d08c4a' }}>Import JSON</button>
          <input ref={importRef} type="file" accept=".json" style={{ display: 'none' }} onChange={e => void handleImport(e)} />
        </div>
        {message && <p style={{ fontSize: 12, color: message.bad ? '#e0556b' : 'var(--color-muted)', marginTop: 6 }}>{message.text}</p>}
      </div>

      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 11 }}>
        {!loaded && <p style={{ textAlign: 'center', color: 'var(--color-faint)', fontSize: 13, padding: '48px 0' }}>Loading…</p>}
        {loaded && records.length === 0 && (
          <div style={{ textAlign: 'center', padding: '56px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <span className="msym" style={{ fontSize: 48, color: 'var(--color-disabled)' }}>person_off</span>
            <p style={{ color: 'var(--color-muted)', fontSize: 14 }}>No characters yet.</p>
            <button onClick={() => void navigate('/characters/new')} style={{ ...linkStyle, color: '#d08c4a', fontSize: 13, fontWeight: 600 }}>Create your first character</button>
          </div>
        )}
        <RecordList />
      </div>
    </div>
  );
}
