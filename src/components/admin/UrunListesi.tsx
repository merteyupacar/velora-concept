"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { seedProducts, formatDims, type Product } from "@/lib/products";
import { yonetimIstemcisi, yoneticiIstegi } from "@/lib/admin/supabase";

export type UrunSatiri = Product & { is_active: boolean; kaynak: "veritabani" | "kod" };

/** Veritabanındaki ürünler + yalnızca kodda olan başlangıç ürünleri (sitedeki birleşimle aynı mantık). */
export async function tumUrunler(): Promise<UrunSatiri[]> {
  const sb = yonetimIstemcisi();
  const { data, error } = (await sb?.from("products").select("*").order("sort_order")) ?? { data: null, error: null };
  if (error) throw new Error(error.message);
  const satirlar = (data ?? []) as (Partial<Product> & { slug: string; is_active: boolean })[];
  const bySlug = new Map(satirlar.map((r) => [r.slug, r]));
  const temiz = (r: object) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null && v !== undefined));
  const liste: UrunSatiri[] = [];
  for (const p of seedProducts) {
    const r = bySlug.get(p.slug);
    liste.push(r ? { ...p, ...(temiz(r) as Partial<Product>), id: p.id, is_active: r.is_active, kaynak: "veritabani" } : { ...p, is_active: true, kaynak: "kod" });
  }
  const bilinen = new Set(seedProducts.map((p) => p.slug));
  for (const r of satirlar) {
    if (bilinen.has(r.slug)) continue;
    liste.push({
      ...(seedProducts[0] as Product),
      ...(temiz(r) as Partial<Product>),
      id: String(r.id ?? r.slug),
      slug: r.slug,
      materials: r.materials ?? [],
      unknown_dims: r.unknown_dims ?? [],
      detail_image_url: r.detail_image_url ?? null,
      model_url: r.model_url ?? null,
      dims_note: r.dims_note ?? null,
      mount: r.mount ?? undefined,
      is_active: r.is_active,
      kaynak: "veritabani",
    } as UrunSatiri);
  }
  return liste.sort((a, b) => a.sort_order - b.sort_order);
}

export function UrunListesi() {
  const [urunler, setUrunler] = useState<UrunSatiri[] | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [ara, setAra] = useState("");
  const [kategori, setKategori] = useState<string | null>(null);

  useEffect(() => {
    tumUrunler()
      .then(setUrunler)
      .catch((e) => setHata(e.message));
  }, []);

  const kategoriler = useMemo(() => [...new Set((urunler ?? []).map((u) => u.category))].sort((a, b) => a.localeCompare(b, "tr")), [urunler]);
  const gosterilen = (urunler ?? []).filter(
    (u) =>
      (!kategori || u.category === kategori) &&
      (!ara || `${u.name} ${u.code} ${u.category}`.toLocaleLowerCase("tr").includes(ara.toLocaleLowerCase("tr"))),
  );

  async function aktiflik(u: UrunSatiri) {
    const sb = yonetimIstemcisi()!;
    const yeni = !u.is_active;
    if (u.kaynak === "kod") {
      setHata("Bu ürün henüz veritabanında yok; önce ürünü açıp bir kez kaydedin.");
      return;
    }
    const { error } = await sb.from("products").update({ is_active: yeni, updated_at: new Date().toISOString() }).eq("slug", u.slug);
    if (error) return setHata(error.message);
    setUrunler((l) => l?.map((x) => (x.slug === u.slug ? { ...x, is_active: yeni } : x)) ?? null);
    yoneticiIstegi("/api/admin/yenile", {}).catch(() => {});
  }

  const ucBoyutsuz = (urunler ?? []).filter((u) => !u.model_url).length;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Katalog</p>
          <h1 className="display mt-2 text-5xl">Ürünler</h1>
          {urunler && (
            <p className="mt-2 text-sm text-clay">
              {urunler.length} ürün · {urunler.filter((u) => u.is_active).length} yayında
              {ucBoyutsuz > 0 && <> · <span className="font-semibold text-accent-deep">{ucBoyutsuz} ürünün 3D modeli yok</span></>}
            </p>
          )}
        </div>
        <Link href="/admin/urun" className="btn btn-accent">
          + Yeni Ürün Ekle
        </Link>
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input className="field sm:max-w-xs" placeholder="Ürün, kod ya da kategori ara…" value={ara} onChange={(e) => setAra(e.target.value)} />
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          <button type="button" onClick={() => setKategori(null)} className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${!kategori ? "border-ink bg-ink text-cream" : "border-ink/15"}`}>
            Tümü
          </button>
          {kategoriler.map((k) => (
            <button key={k} type="button" onClick={() => setKategori(k)} className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${kategori === k ? "border-ink bg-ink text-cream" : "border-ink/15"}`}>
              {k}
            </button>
          ))}
        </div>
      </div>

      {hata && <p className="mt-5 rounded-xl bg-accent/10 px-4 py-3 text-sm font-medium text-accent-deep">{hata}</p>}
      {!urunler && !hata && <p className="mt-10 text-sm text-clay">Yükleniyor…</p>}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {gosterilen.map((u) => (
          <div key={u.slug} className={`flex gap-4 rounded-2xl border bg-white p-3 ${u.is_active ? "border-[#e2d3bb]" : "border-dashed border-ink/20 opacity-60"}`}>
            <Link href={`/admin/urun?slug=${u.slug}`} className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u.image_url} alt="" className="h-24 w-20 rounded-xl object-cover" />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={`/admin/urun?slug=${u.slug}`} className="block truncate font-semibold hover:text-accent">
                {u.name}
              </Link>
              <p className="text-xs text-clay">
                {u.code} · {u.category}
              </p>
              <p className="mt-0.5 text-xs tabular-nums text-clay">{formatDims(u)}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className={`rounded-full px-2 py-0.5 text-[0.65rem] font-bold ${u.model_url ? "bg-emerald-50 text-emerald-700" : "bg-accent/10 text-accent-deep"}`}>
                  {u.model_url ? "3D hazır" : "3D yok"}
                </span>
                {u.mount === "wall" && <span className="rounded-full bg-sand px-2 py-0.5 text-[0.65rem] font-bold text-cocoa">Duvar</span>}
                <button type="button" onClick={() => aktiflik(u)} className={`ml-auto rounded-full px-2.5 py-1 text-[0.65rem] font-bold ${u.is_active ? "bg-ink text-cream" : "border border-ink/20"}`}>
                  {u.is_active ? "Yayında" : "Gizli"}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
