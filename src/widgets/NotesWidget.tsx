import { useState } from 'react';
import { registerWidget } from './registry';
import type { WidgetProps } from './registry';

function NotesWidget({ ch }: WidgetProps) {
  const notes = ch.record.notes;
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(notes);

  const save = () => { ch.act.update(r => ({ ...r, notes: val })); setEditing(false); };

  if (editing) {
    return (
      <div className="p-3 space-y-2">
        <textarea value={val} onChange={e => setVal(e.target.value)} rows={5} autoFocus placeholder="Notes…"
          className="w-full bg-[var(--color-raised)] rounded-lg p-2 text-sm resize-none outline-none focus:ring-1 focus:ring-amber-500 placeholder:text-[var(--color-faint)]" />
        <div className="flex gap-2">
          <button onClick={save} className="flex-1 py-1.5 bg-amber-500 text-slate-900 font-semibold rounded-lg text-xs">Save</button>
          <button onClick={() => { setVal(notes); setEditing(false); }} className="px-3 py-1.5 bg-[var(--color-raised)] rounded-lg text-xs text-[var(--color-text-2)]">Cancel</button>
        </div>
      </div>
    );
  }
  return (
    <div className="p-3 min-h-[5rem] cursor-pointer" onClick={() => { setVal(notes); setEditing(true); }}>
      {notes ? <p className="text-sm text-[var(--color-text-2)] whitespace-pre-wrap line-clamp-6">{notes}</p> : <p className="text-sm text-[var(--color-faint)]">Tap to add notes…</p>}
    </div>
  );
}

registerWidget({ typeId: 'notes', label: 'Notes', icon: 'edit_note', defaultConfig: {}, defaultSpan: 2, component: NotesWidget });
