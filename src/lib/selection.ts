"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type SelectionLine = { slug: string; qty: number };

type SelectionState = {
  lines: SelectionLine[];
  designId: string | null;
  add: (slug: string, qty?: number) => void;
  setQty: (slug: string, qty: number) => void;
  remove: (slug: string) => void;
  replace: (lines: SelectionLine[], designId?: string | null) => void;
  clear: () => void;
};

/** Teklif listesi — tarayıcıda saklanır. */
export const useSelection = create<SelectionState>()(
  persist(
    (set) => ({
      lines: [],
      designId: null,
      add: (slug, qty = 1) =>
        set((s) => {
          const found = s.lines.find((l) => l.slug === slug);
          return {
            lines: found
              ? s.lines.map((l) => (l.slug === slug ? { ...l, qty: Math.min(20, l.qty + qty) } : l))
              : [...s.lines, { slug, qty }],
          };
        }),
      setQty: (slug, qty) =>
        set((s) => ({
          lines: s.lines.map((l) => (l.slug === slug ? { ...l, qty: Math.max(1, Math.min(20, qty)) } : l)),
        })),
      remove: (slug) => set((s) => ({ lines: s.lines.filter((l) => l.slug !== slug) })),
      replace: (lines, designId = null) => set({ lines, designId }),
      clear: () => set({ lines: [], designId: null }),
    }),
    { name: "velora-teklif", version: 1 },
  ),
);

export function useSelectionCount() {
  return useSelection((s) => s.lines.reduce((n, l) => n + l.qty, 0));
}
