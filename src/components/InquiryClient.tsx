"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { formatDims, type Product } from "@/lib/products";
import { useSelection } from "@/lib/selection";
import { useHydrated } from "@/lib/useHydrated";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { ArrowRight, Check, Cube, Minus, Plus, Trash } from "./icons";

type Status = "idle" | "sending" | "sent" | "error";

export function InquiryClient({ products }: { products: Product[] }) {
  const hydrated = useHydrated();
  const { lines, designId, setQty, remove, add, clear } = useSelection();
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const rows = (hydrated ? lines : []).flatMap((l) => {
    const p = bySlug.get(l.slug);
    return p ? [{ ...l, product: p }] : [];
  });
  const suggestions = products.filter((p) => !rows.some((r) => r.slug === p.slug)).slice(0, 8);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const val = (k: string) => String(fd.get(k) ?? "").trim();
    // bot tuzağı
    if (val("website")) return;

    if (!supabase) {
      setStatus("error");
      setError("Talep altyapısı henüz bağlanmadı. Lütfen daha sonra tekrar deneyin.");
      return;
    }
    setStatus("sending");
    setError(null);
    const { error: err } = await supabase.from("inquiries").insert({
      full_name: val("full_name"),
      phone: val("phone"),
      email: val("email") || null,
      city: val("city") || null,
      message: val("message") || null,
      design_id: designId,
      items: rows.map((r) => ({
        slug: r.slug,
        code: r.product.code,
        name: r.product.name,
        qty: r.qty,
      })),
    });
    if (err) {
      setStatus("error");
      setError("Talebiniz gönderilemedi. Bilgileri kontrol edip tekrar dener misiniz?");
      return;
    }
    setStatus("sent");
    clear();
  }

  if (status === "sent") {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-5 text-center">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-accent text-white">
          <Check width={28} height={28} />
        </span>
        <h1 className="display mt-8 text-6xl">Siparişiniz bize ulaştı.</h1>
        <p className="mt-4 leading-relaxed text-cocoa/80">
          Siparişinizi aldık. Fiyat, ödeme ve teslimat bilgisi için en kısa sürede sizi arayacağız.
        </p>
        <Link href="/koleksiyon" className="btn btn-primary mt-9">
          Koleksiyona Dön
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] px-5 pb-24 pt-12 md:px-10 md:pb-32 md:pt-20">
      <p className="eyebrow rise">Sepetim</p>
      <h1 className="display rise mt-4 text-6xl md:text-8xl" style={{ ["--rise-delay" as string]: "80ms" }}>
        Seçkiniz, <em>eviniz.</em>
      </h1>

      <div className="mt-14 grid gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20">
        {/* Liste */}
        <div>
          {rows.length === 0 ? (
            <div className="rounded-[1.75rem] border border-dashed border-ink/25 p-10 text-center">
              <p className="display text-3xl">Sepetiniz şimdilik boş.</p>
              <p className="mt-2 text-sm text-clay">
                Koleksiyondan ürün ekleyin ya da odanızın fotoğrafını yükleyip mobilyaları yerleştirin.
              </p>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <Link href="/koleksiyon" className="btn btn-sm btn-primary">Koleksiyona Göz At</Link>
                <Link href="/evinde-dene?mod=oda" className="btn btn-sm btn-ghost"><Cube /> Odamda Dene</Link>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-ink/12 border-y border-ink/12">
              {rows.map((r) => (
                <li key={r.slug} className="flex items-center gap-5 py-5">
                  <Link href={`/urun/${r.slug}`} className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-sand">
                    <Image src={r.product.image_url} alt={r.product.name} fill sizes="96px" className="object-cover" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.65rem] font-bold tracking-[0.2em] text-clay">{r.product.code}</p>
                    <Link href={`/urun/${r.slug}`} className="display block truncate text-2xl hover:text-accent">
                      {r.product.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-clay">{formatDims(r.product)}</p>
                  </div>
                  <div className="flex items-center gap-1 rounded-full border border-ink/15 p-1">
                    <button type="button" aria-label="Azalt" className="grid h-8 w-8 place-items-center rounded-full hover:bg-ink/5" onClick={() => setQty(r.slug, r.qty - 1)}>
                      <Minus width={14} height={14} />
                    </button>
                    <span className="w-6 text-center text-sm font-semibold tabular-nums">{r.qty}</span>
                    <button type="button" aria-label="Artır" className="grid h-8 w-8 place-items-center rounded-full hover:bg-ink/5" onClick={() => setQty(r.slug, r.qty + 1)}>
                      <Plus width={14} height={14} />
                    </button>
                  </div>
                  <button type="button" aria-label={`${r.product.name} ürününü çıkar`} className="grid h-9 w-9 place-items-center rounded-full text-clay hover:bg-ink/5 hover:text-accent" onClick={() => remove(r.slug)}>
                    <Trash width={16} height={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {designId && rows.length > 0 && (
            <p className="mt-5 flex items-center gap-2 rounded-2xl bg-sand px-4 py-3 text-sm text-cocoa">
              <Cube width={16} height={16} />
              Oda tasarımınız siparişinize eklenecek.
              <Link href={`/evinde-dene?tasarim=${designId}`} className="font-semibold underline underline-offset-4 hover:text-accent">
                Tasarımı aç
              </Link>
            </p>
          )}

          {hydrated && suggestions.length > 0 && (
            <div className="mt-10">
              <p className="eyebrow">Sepete ekleyin</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {suggestions.map((p) => (
                  <button key={p.slug} type="button" onClick={() => add(p.slug)} className="flex items-center gap-2 rounded-full border border-ink/15 py-1.5 pl-1.5 pr-4 text-sm font-medium transition-colors hover:border-ink hover:bg-ink hover:text-cream">
                    <span className="relative h-8 w-8 overflow-hidden rounded-full bg-sand">
                      <Image src={p.image_url} alt="" fill sizes="32px" className="object-cover" />
                    </span>
                    {p.name}
                    <Plus width={14} height={14} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Form */}
        <form onSubmit={onSubmit} className="rounded-[2rem] bg-sand/70 p-7 md:p-10 lg:sticky lg:top-28 lg:self-start">
          <h2 className="display text-4xl">İletişim bilgileriniz</h2>
          <p className="mt-2 text-sm text-clay">Siparişiniz için size ulaşabilmemiz yeterli.</p>

          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1.5 block text-xs font-semibold">Ad Soyad *</span>
              <input className="field" name="full_name" required minLength={2} maxLength={120} autoComplete="name" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold">Telefon *</span>
              <input className="field" name="phone" type="tel" required minLength={7} maxLength={30} autoComplete="tel" inputMode="tel" placeholder="05__ ___ __ __" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold">Şehir</span>
              <input className="field" name="city" maxLength={80} autoComplete="address-level1" />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1.5 block text-xs font-semibold">E-posta</span>
              <input className="field" name="email" type="email" maxLength={200} autoComplete="email" />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1.5 block text-xs font-semibold">Notunuz</span>
              <textarea className="field" name="message" rows={4} maxLength={2000} placeholder="Ölçü, renk veya teslimatla ilgili eklemek istedikleriniz" />
            </label>
            {/* bot tuzağı — kullanıcılar görmez */}
            <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
          </div>

          {error && (
            <p role="alert" className="mt-5 rounded-xl bg-accent/10 px-4 py-3 text-sm font-medium text-accent-deep">
              {error}
            </p>
          )}
          {!isSupabaseConfigured && !error && (
            <p className="mt-5 rounded-xl bg-ink/5 px-4 py-3 text-xs text-clay">
              Talep altyapısı (Supabase) henüz bağlanmadı; form bağlantı kurulduğunda çalışır.
            </p>
          )}

          <button type="submit" className="btn btn-accent mt-7 w-full" disabled={status === "sending"}>
            {status === "sending" ? "Gönderiliyor…" : "Siparişi Gönder"}
            <ArrowRight />
          </button>
          <p className="mt-4 text-center text-[0.7rem] leading-relaxed text-clay">
            Siparişinizin ardından fiyat, ödeme ve teslimat için sizi arıyoruz. Bilgileriniz yalnızca siparişinizle ilgili size ulaşmak için kullanılır.
          </p>
        </form>
      </div>
    </div>
  );
}
