// The listings picked to be compared, in the order of their letters: a few rents, and a few
// sales, which are never compared with each other. They belong to the tab: a reload keeps them.
// Not in the address, as the rest of what is on screen: Back would undo the picks made in the
// listings opened since (each is a step of the history). The address holds a comparison that is
// open (`?cmp=`), which a link or a reload shows again.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Operation } from '@/data/schema';
import { togglePick } from '@/domain/compare';

type Picked = Record<Operation, readonly string[]>;

type CompareState = {
  picked: Picked;
  setPicked: (operation: Operation, ids: readonly string[]) => void;
  /** Adds a listing to the comparison, or takes it out. False when there is no room for it. */
  toggle: (operation: Operation, id: string) => boolean;
};

export const useCompareStore = create<CompareState>()(
  persist(
    (set, get) => ({
      picked: { rent: [], sale: [] },
      setPicked: (operation, ids) =>
        set(({ picked }) => ({ picked: { ...picked, [operation]: ids } })),
      toggle: (operation, id) => {
        const next = togglePick(get().picked[operation], id);
        if (next === null) {
          return false;
        }
        get().setPicked(operation, next);
        return true;
      },
    }),
    {
      name: 'pi:compare',
      storage: createJSONStorage(() => sessionStorage),
      partialize: ({ picked }) => ({ picked }),
    },
  ),
);
