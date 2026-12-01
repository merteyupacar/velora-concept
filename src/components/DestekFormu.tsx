"use client";

import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { ArrowRight, Check } from "./icons";

const KONULAR = ["Teslimat", "Montaj", "Garanti / arıza", "İade / cayma", "Değişim", "Sipariş durumu", "Diğer"];

/** Satış sonrası destek talebi: sipariş talepleriyle aynı tabloya (inquiries) "Satış sonrası" notuyla yazılır. */
export function DestekFormu() {
  const [durum, setDurum] = useState<"bos" | "gonderiliyor" | "gonderildi" | "hata">("bos");
  const [konu, setKonu] = useState(KONULAR[0]);

  async function gonder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = (k: string) => String(fd.get(k) ?? "").trim();
    if (v("website")) return;
    if (!supabase) return setDurum("hata");
    setDurum("gonderiliyor");
    const { error } = await supabase.from("inquiries").insert({
      full_name: v("ad"),
      phone: v("telefon"),
      email: v("eposta") || null,
      city: null,
      message: `[Satış sonrası · ${konu}]${v("siparis") ? ` Sipariş: ${v("siparis")}.` : ""} ${v("mesaj")}`.slice(0, 2000),
      items: [],
    });
    setDurum(error ? "hata" : "gonderildi");
  }

  if (durum === "gonderildi") {
    return (
      <div className="grid place-items-center rounded-[2rem] border border-[#e2d3bb] bg-white/70 p-10 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-gradient-to-b from-[#f3dfb1] to-[#c79a5c] text-ink">
          <Check width={24} height={24} />
        </span>
        <p className="display mt-6 text-4xl">Talebiniz alındı.</p>
        <p className="mt-2 max-w-sm text-sm text-clay">Destek ekibimiz en kısa sürede sizinle iletişime geçecek.</p>
      </div>
    );
  }

  return (
    <form onSubmit={gonder} className="rounded-[2rem] border border-[#e2d3bb] bg-white/70 p-6 md:p-9">
      <p className="display text-3xl">Destek talebi</p>
      <p className="mt-1 text-sm text-clay">Konu seçin, kısaca anlatın.</p>
      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Konu">
        {KONULAR.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKonu(k)}
            aria-pressed={konu === k}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${konu === k ? "border-ink bg-ink text-cream" : "border-ink/15 hover:border-ink/50"}`}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-xs font-semibold">Ad Soyad *</span>
          <input className="field" name="ad" required minLength={2} maxLength={120} autoComplete="name" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold">Telefon *</span>
          <input className="field" name="telefon" type="tel" required minLength={7} maxLength={30} autoComplete="tel" inputMode="tel" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold">E-posta</span>
          <input className="field" name="eposta" type="email" maxLength={200} autoComplete="email" />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-xs font-semibold">Sipariş bilgisi</span>
          <input className="field" name="siparis" maxLength={80} placeholder="Varsa sipariş tarihi ya da ürün adı" />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-xs font-semibold">Mesajınız *</span>
          <textarea className="field" name="mesaj" rows={5} required minLength={5} maxLength={1800} />
        </label>
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      </div>
      {durum === "hata" && <p role="alert" className="mt-4 rounded-xl bg-accent/10 px-4 py-3 text-sm font-medium text-accent-deep">Talebiniz gönderilemedi. Lütfen tekrar deneyin.</p>}
      <button type="submit" className="btn btn-accent mt-6 w-full" disabled={durum === "gonderiliyor"}>
        {durum === "gonderiliyor" ? "Gönderiliyor…" : "Talebi Gönder"} <ArrowRight />
      </button>
      <p className="mt-3 text-center text-[0.7rem] text-clay">Bilgileriniz KVKK Aydınlatma Metni kapsamında yalnızca talebiniz için kullanılır.</p>
    </form>
  );
}
