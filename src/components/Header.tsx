"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "./Logo";
import { Bag, Close, Menu } from "./icons";
import { useSelectionCount } from "@/lib/selection";
import { useHydrated } from "@/lib/useHydrated";

const links = [
  { href: "/koleksiyon", label: "Koleksiyon" },
  { href: "/evinde-dene", label: "Odamda Dene" },
  { href: "/#nasil-calisir", label: "Nasıl Çalışır" },
];

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const hydrated = useHydrated();
  const count = useSelectionCount();
  const shown = hydrated ? count : 0;

  // Yönetim panelinin kendi üst çubuğu var.
  if (pathname.startsWith("/admin")) return null;

  return (
    <header className="sticky top-0 z-40 gold-hairline border-b bg-cream/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[4.5rem] max-w-[1400px] items-center justify-between gap-3 px-4 md:px-10">
        <Link href="/" onClick={() => setOpen(false)} className="flex shrink-0 items-center gap-2.5" aria-label="Velora Concept ana sayfa">
          <Image
            src="/brand/v-emblem.png"
            alt=""
            width={568}
            height={346}
            priority
            className="h-8 w-auto md:h-10"
          />
          <Logo className="scale-[0.86] origin-left md:scale-100" />
        </Link>

        <nav className="hidden items-center gap-9 md:flex" aria-label="Ana menü">
          {links.map((l) => {
            const active = l.href !== "/#nasil-calisir" && pathname.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`group relative text-[0.82rem] font-semibold tracking-wide transition-colors hover:text-accent ${
                  active ? "text-accent" : "text-ink"
                }`}
              >
                {l.label}
                <span
                  className={`absolute -bottom-1.5 left-0 h-px bg-accent transition-all duration-300 ${
                    active ? "w-full" : "w-0 group-hover:w-full"
                  }`}
                />
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/evinde-dene"
            className="btn btn-sm btn-accent hidden lg:inline-flex"
            onClick={() => setOpen(false)}
          >
            Odamı Yükle
          </Link>
          <Link
            href="/teklif"
            aria-label={`Sepetim, ${shown} ürün`}
            className="relative grid h-10 w-10 place-items-center rounded-full border border-ink/15 transition-colors hover:border-accent hover:text-accent md:w-auto md:gap-2 md:px-4 md:[display:inline-flex] md:items-center"
            onClick={() => setOpen(false)}
          >
            <Bag width={18} height={18} />
            <span className="hidden text-[0.8rem] font-semibold md:inline">Sepetim</span>
            {shown > 0 && (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[0.65rem] font-bold text-white md:static">
                {shown}
              </span>
            )}
          </Link>
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-full border border-ink/15 md:hidden"
            aria-label={open ? "Menüyü kapat" : "Menüyü aç"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <Close /> : <Menu />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-ink/10 bg-cream px-5 pb-6 pt-2 md:hidden" aria-label="Mobil menü">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="display block border-b border-ink/10 py-4 text-3xl"
            >
              {l.label}
            </Link>
          ))}
          <Link href="/evinde-dene" onClick={() => setOpen(false)} className="btn btn-accent mt-6 w-full">
            Odamın Fotoğrafını Yükle
          </Link>
        </nav>
      )}
    </header>
  );
}
