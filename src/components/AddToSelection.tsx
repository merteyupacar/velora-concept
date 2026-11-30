"use client";

import Link from "next/link";
import { useState } from "react";
import { useSelection } from "@/lib/selection";
import { useHydrated } from "@/lib/useHydrated";
import { Check, Plus } from "./icons";

export function AddToSelection({ slug }: { slug: string }) {
  const add = useSelection((s) => s.add);
  const inList = useSelection((s) => s.lines.some((l) => l.slug === slug));
  const hydrated = useHydrated();
  const [justAdded, setJustAdded] = useState(false);

  if (hydrated && inList) {
    return (
      <Link href="/teklif" className="btn btn-ghost w-full sm:w-auto">
        <Check />
        {justAdded ? "Eklendi — listeye git" : "Teklif listenizde — listeye git"}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className="btn btn-ghost w-full sm:w-auto"
      onClick={() => {
        add(slug);
        setJustAdded(true);
      }}
    >
      <Plus />
      Teklif Listesine Ekle
    </button>
  );
}
