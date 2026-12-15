import { create } from 'zustand';

/** Kinds of reference a {@tag …} link (or a spell/item button) can open in the popup. */
export type RefKind =
  | 'spell' | 'item' | 'creature' | 'condition' | 'disease' | 'feat' | 'race' | 'background'
  | 'optfeature' | 'skill' | 'sense' | 'action' | 'variantrule';

export interface RefTarget {
  kind: RefKind;
  name: string;
  /** Omitted = the 5etools default source for the kind (PHB for most, DMG for items, MM for creatures). */
  source?: string;
}

interface ReferencePopupState {
  /** Open popups, bottom first; a link inside a popup opens on top, closing returns to the one below. */
  stack: RefTarget[];
  open: (target: RefTarget) => void;
  close: () => void;
  closeAll: () => void;
}

export const useReferencePopupStore = create<ReferencePopupState>(set => ({
  stack: [],
  open: target => set(s => ({ stack: [...s.stack, target] })),
  close: () => set(s => ({ stack: s.stack.slice(0, -1) })),
  closeAll: () => set({ stack: [] }),
}));

/** Opens a reference in the popup, over whatever page is showing. */
export const openReference = (target: RefTarget) => useReferencePopupStore.getState().open(target);
