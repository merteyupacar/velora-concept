"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { yonetimIstemcisi } from "@/lib/admin/supabase";

type Durum = { kind: "yukleniyor" } | { kind: "giris" } | { kind: "yetkisiz"; eposta: string } | { kind: "hazir"; oturum: Session };

const OturumBaglam = createContext<Session | null>(null);
export const useYonetici = () => useContext(OturumBaglam);

export function AdminKabuk({ children }: { children: ReactNode }) {
  const sb = yonetimIstemcisi();
  const [durum, setDurum] = useState<Durum>({ kind: "yukleniyor" });
  const pathname = usePathname();

  useEffect(() => {
    if (!sb) return;
    let canli = true;
    const kontrol = async (s: Session | null) => {
      if (!canli) return;
      if (!s) return setDurum({ kind: "giris" });
      const { data } = await sb.rpc("is_admin");
      if (!canli) return;
      setDurum(data === true ? { kind: "hazir", oturum: s } : { kind: "yetkisiz", eposta: s.user.email ?? "" });
    };
    sb.auth.getSession().then(({ data }) => kontrol(data.session));
    const { data: abone } = sb.auth.onAuthStateChange((_olay, s) => {
      setTimeout(() => kontrol(s), 0);
    });
    return () => {
      canli = false;
      abone.subscription.unsubscribe();
    };
  }, [sb]);

  if (!sb) return <Kutu baslik="Supabase yapılandırılmamış">Ortam değişkenlerini kontrol edin.</Kutu>;
  if (durum.kind === "yukleniyor")
    return (
      <div className="grid min-h-dvh place-items-center bg-cream">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-accent/30 border-t-accent" />
      </div>
    );
  if (durum.kind === "giris") return <GirisFormu />;
  if (durum.kind === "yetkisiz")
    return (
      <Kutu baslik="Yetkiniz yok">
        <p>
          <b>{durum.eposta}</b> hesabı yönetici listesinde değil. Supabase’te <code>admins</code> tablosuna bu e-postayı ekleyin.
        </p>
        <button type="button" className="btn btn-sm btn-ghost mt-5" onClick={() => sb.auth.signOut()}>
          Çıkış yap
        </button>
      </Kutu>
    );

  const menu = [
    { href: "/admin", ad: "Ürünler" },
    { href: "/admin/urun", ad: "Yeni Ürün" },
    { href: "/admin/talepler", ad: "Talepler" },
  ];
  return (
    <OturumBaglam.Provider value={durum.oturum}>
      <div className="min-h-dvh bg-[#f6f1ea]">
        <header className="on-dark sticky top-0 z-40 bg-ink text-cream">
          <div className="mx-auto flex max-w-[1300px] items-center gap-4 px-4 py-3 md:px-8">
            <Link href="/admin" className="flex items-center gap-3">
              <Image src="/brand/v-emblem.png" alt="" width={568} height={346} className="h-7 w-auto" />
              <span className="text-sm font-semibold tracking-wide">Velora Yönetim</span>
            </Link>
            <nav className="ml-2 hidden gap-1 sm:flex">
              {menu.map((m) => {
                const aktif = m.href === "/admin" ? pathname === "/admin" : pathname.startsWith(m.href);
                return (
                  <Link key={m.href} href={m.href} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${aktif ? "bg-cream text-ink" : "text-cream/70 hover:text-cream"}`}>
                    {m.ad}
                  </Link>
                );
              })}
            </nav>
            <div className="ml-auto flex items-center gap-3 text-xs">
              <Link href="/" target="_blank" className="text-cream/60 hover:text-[#e9cf98]">
                Siteyi aç ↗
              </Link>
              <button type="button" onClick={() => sb.auth.signOut()} className="rounded-full border border-cream/20 px-3 py-1.5 font-semibold hover:border-[#d8b878]">
                Çıkış
              </button>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-4 pb-3 sm:hidden">
            {menu.map((m) => (
              <Link key={m.href} href={m.href} className="whitespace-nowrap rounded-full border border-cream/15 px-3 py-1.5 text-xs font-semibold">
                {m.ad}
              </Link>
            ))}
          </nav>
          <div aria-hidden className="gold-rule" />
        </header>
        <main className="mx-auto max-w-[1300px] px-4 py-8 md:px-8">{children}</main>
      </div>
    </OturumBaglam.Provider>
  );
}

function Kutu({ baslik, children }: { baslik: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-cream p-5">
      <div className="w-full max-w-md rounded-[1.75rem] border border-[#e2d3bb] bg-white/80 p-8 text-sm leading-relaxed text-cocoa">
        <p className="display text-3xl">{baslik}</p>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}

function GirisFormu() {
  const sb = yonetimIstemcisi()!;
  const [hata, setHata] = useState<string | null>(null);
  const [bekle, setBekle] = useState(false);
  async function gonder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBekle(true);
    setHata(null);
    const { error } = await sb.auth.signInWithPassword({ email: String(fd.get("eposta")).trim(), password: String(fd.get("sifre")) });
    setBekle(false);
    if (error) setHata("E-posta ya da şifre hatalı.");
  }
  return (
    <div className="grid min-h-dvh place-items-center bg-ink p-5">
      <form onSubmit={gonder} className="w-full max-w-sm rounded-[2rem] bg-cream p-8 shadow-2xl">
        <Image src="/brand/logo.png" alt="Velora Concept" width={900} height={800} className="mx-auto h-auto w-40" priority />
        <p className="mt-6 text-center text-xs font-semibold uppercase tracking-[0.2em] text-accent">Yönetim Paneli</p>
        <label className="mt-6 block">
          <span className="mb-1.5 block text-xs font-semibold">E-posta</span>
          <input className="field" name="eposta" type="email" required autoComplete="username" />
        </label>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-xs font-semibold">Şifre</span>
          <input className="field" name="sifre" type="password" required autoComplete="current-password" />
        </label>
        {hata && <p className="mt-4 rounded-xl bg-accent/10 px-4 py-2.5 text-sm font-medium text-accent-deep">{hata}</p>}
        <button type="submit" className="btn btn-accent mt-6 w-full" disabled={bekle}>
          {bekle ? "Giriş yapılıyor…" : "Giriş Yap"}
        </button>
      </form>
    </div>
  );
}
