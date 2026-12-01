"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Product } from "@/lib/products";
import { ProductCard } from "./ProductCard";

export function CollectionGrid({ products }: { products: Product[] }) {
  const categories = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of products) m.set(p.category, (m.get(p.category) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "tr"));
  }, [products]);
  const istenen = useSearchParams().get("kategori");
  const [active, setActive] = useState<string | null>(() => (istenen && categories.some(([c]) => c === istenen) ? istenen : null));
  const shown = active ? products.filter((p) => p.category === active) : products;

  const chip = (on: boolean) =>
    `whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
      on ? "border-ink bg-ink text-cream" : "border-ink/15 text-cocoa hover:border-ink/50"
    }`;

  return (
    <>
      <div className="-mx-5 mt-12 overflow-x-auto px-5 pb-2 md:mx-0 md:px-0">
        <div className="flex w-max gap-2 md:w-auto md:flex-wrap" role="group" aria-label="Kategori filtresi">
          <button type="button" className={chip(active === null)} aria-pressed={active === null} onClick={() => setActive(null)}>
            Tümü <span className="opacity-60">{products.length}</span>
          </button>
          {categories.map(([c, n]) => (
            <button key={c} type="button" className={chip(active === c)} aria-pressed={active === c} onClick={() => setActive(c)}>
              {c} <span className="opacity-60">{n}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-12 grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((p, i) => (
          <ProductCard key={p.id} product={p} priority={i < 3} />
        ))}
      </div>
    </>
  );
}
