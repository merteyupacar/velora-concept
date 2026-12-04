"use client";

import { useEffect, useState } from "react";
import { yonetimIstemcisi } from "@/lib/admin/supabase";

type Talep = {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  city: string | null;
  message: string | null;
  items: { slug: string; qty: number }[];
  design_id: string | null;
  status: string;
  created_at: string;
};

const DURUMLAR = ["yeni", "arandı", "teklif verildi", "satıldı", "iptal"];
const tarih = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short" });

export function Talepler() {
  const [liste, setListe] = useState<Talep[] | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<"hepsi" | "siparis" | "destek">("hepsi");

  useEffect(() => {
    yonetimIstemcisi()
      ?.from("inquiries")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(300)
      .then(({ data, error }) => (error ? setHata(error.message) : setListe(data as Talep[])));
  }, []);

  async function durumDegistir(t: Talep, status: string) {
    const { error } = await yonetimIstemcisi()!.from("inquiries").update({ status }).eq("id", t.id);
    if (error) return setHata(error.message);
    setListe((l) => l?.map((x) => (x.id === t.id ? { ...x, status } : x)) ?? null);
  }

  const destekMi = (t: Talep) => (t.message ?? "").startsWith("[Satış sonrası");
  const gosterilen = (liste ?? []).filter((t) => filtre === "hepsi" || (filtre === "destek") === destekMi(t));
  const yeniSayisi = (liste ?? []).filter((t) => t.status === "yeni").length;

  return (
    <div>
      <p className="eyebrow">Müşteriler</p>
      <h1 className="display mt-2 text-5xl">Talepler</h1>
      {liste && <p className="mt-2 text-sm text-clay">{liste.length} talep · {yeniSayisi} yeni</p>}
      <div className="mt-6 flex gap-1.5">
        {(
          [
            ["hepsi", "Tümü"],
            ["siparis", "Sipariş talepleri"],
            ["destek", "Satış sonrası"],
          ] as const
        ).map(([k, a]) => (
          <button key={k} type="button" onClick={() => setFiltre(k)} className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${filtre === k ? "border-ink bg-ink text-cream" : "border-ink/15"}`}>
            {a}
          </button>
        ))}
      </div>
      {hata && <p className="mt-5 rounded-xl bg-accent/10 px-4 py-3 text-sm font-medium text-accent-deep">{hata}</p>}
      {!liste && !hata && <p className="mt-8 text-sm text-clay">Yükleniyor…</p>}
      {liste && gosterilen.length === 0 && <p className="mt-8 text-sm text-clay">Henüz talep yok.</p>}
      <div className="mt-6 space-y-3">
        {gosterilen.map((t) => (
          <article key={t.id} className={`rounded-2xl border bg-white p-4 md:p-5 ${t.status === "yeni" ? "border-accent/60" : "border-[#e2d3bb]"}`}>
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {t.full_name} {t.status === "yeni" && <span className="ml-1 rounded-full bg-accent px-2 py-0.5 text-[0.62rem] font-bold text-white">YENİ</span>}
                </p>
                <p className="mt-0.5 text-xs text-clay">
                  {tarih.format(new Date(t.created_at))}
                  {t.city && ` · ${t.city}`}
                </p>
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <a href={`tel:${t.phone.replace(/\s/g, "")}`} className="font-semibold text-accent underline-offset-2 hover:underline">
                    {t.phone}
                  </a>
                  {t.email && (
                    <a href={`mailto:${t.email}`} className="text-cocoa underline-offset-2 hover:underline">
                      {t.email}
                    </a>
                  )}
                </p>
              </div>
              <select value={t.status} onChange={(e) => durumDegistir(t, e.target.value)} className="field !h-9 !w-auto !py-0 text-xs font-semibold">
                {DURUMLAR.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            {t.message && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-sand/60 px-3.5 py-2.5 text-sm leading-relaxed">{t.message}</p>}
            {t.items?.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {t.items.map((i) => (
                  <li key={i.slug}>
                    <a href={`/urun/${i.slug}`} target="_blank" className="rounded-full border border-ink/15 px-2.5 py-1 text-xs font-semibold hover:border-accent">
                      {i.slug} × {i.qty}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {t.design_id && (
              <a href={`/evinde-dene?tasarim=${t.design_id}`} target="_blank" className="mt-3 inline-block text-xs font-semibold text-accent underline">
                Müşterinin oda tasarımını aç ↗
              </a>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
