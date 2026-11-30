"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "./Logo";
import { Close, Menu } from "./icons";
import { useSelectionCount } from "@/lib/selection";
import { useHydrated } from "@/lib/useHydrated";

const links = [
  { href: "/koleksiyon", label: "Koleksiyon" },
  { href: "/evinde-dene", label: "Evinde Dene" },
  { href: "/#nasil-calisir", label: "Nasıl Çalışır" },
];

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const hydrated = useHydrated();
  const count = useSelectionCount();
  const shown = hydrated ? count : 0;

  return (
    <header className="sticky top-0 z-40 gold-hairline border-b bg-cream/85 backdrop-blur-md">
      <div className="mx-auto flex h-[4.5rem] max-w-[1400px] items-center justify-between px-5 md:px-10">
        <Link href="/" onClick={() => setOpen(false)} className="flex shrink-0 items-center gap-2.5" aria-label="Velora Concept ana sayfa">
          <Image
            src="/brand/v-emblem.jpg"
            alt=""
            width={530}
            height={317}
            priority
            className="h-9 w-auto mix-blend-multiply md:h-10"
          />
          <Logo />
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
          <Link href="/teklif" className="btn btn-sm btn-ghost" onClick={() => setOpen(false)}>
            Teklif Listesi
            <span
              className={`grid h-5 min-w-5 place-items-center rounded-full px-1 text-[0.68rem] font-bold ${
                shown > 0 ? "bg-accent text-white" : "bg-ink/10 text-ink"
              }`}
            >
              {shown}
            </span>
          </Link>
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-full border border-ink/20 md:hidden"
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
        </nav>
      )}
    </header>
  );
}
