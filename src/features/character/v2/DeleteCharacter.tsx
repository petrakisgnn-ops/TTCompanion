import { useState } from 'react';
import type { CharacterRecord } from '../../../domain/character/record';
import { useCharacterRecordStore } from '../../../stores/characterRecordStore';
import { Sheet } from '../../../ui/Sheet';
import { SmallButton } from './ui';

/** Trash button + confirmation sheet. `onDeleted` runs after the record is gone (e.g. navigate away). */
export function DeleteCharacterButton({ record, onDeleted }: { record: CharacterRecord; onDeleted?: () => void }) {
  const [open, setOpen] = useState(false);
  const remove = async () => {
    await useCharacterRecordStore.getState().remove(record.id);
    setOpen(false);
    onDeleted?.();
  };
  return (
    <>
      <button type="button" aria-label={`Delete ${record.name}`} title="Delete character"
        onClick={e => { e.stopPropagation(); setOpen(true); }}
        className="w-10 h-10 flex items-center justify-center rounded-xl text-[var(--color-muted)] hover:text-[var(--color-bad)]">
        <span className="msym" style={{ fontSize: 20 }}>delete</span>
      </button>
      {open && (
        <Sheet icon="delete" title={`Delete ${record.name}?`} onClose={() => setOpen(false)} maxHeight="40vh">
          <p className="text-sm text-[var(--color-text-2)] mb-4">
            This removes the character, their choices, inventory and notes from this device. It can't be undone —
            export the party first if you want a backup.
          </p>
          <div className="flex gap-2">
            <SmallButton tone="bad" onClick={() => void remove()}>Delete</SmallButton>
            <SmallButton onClick={() => setOpen(false)}>Cancel</SmallButton>
          </div>
        </Sheet>
      )}
    </>
  );
}
