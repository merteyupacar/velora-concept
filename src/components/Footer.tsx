"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";

export function Footer() {
  const pathname = usePathname();
  // Stüdyo tam ekran bir çalışma alanıdır; altbilgi gösterilmez.
  if (pathname.startsWith("/evinde-dene")) return null;

  return (
    <footer className="on-dark bg-ink text-cream">
      <div aria-hidden className="gold-rule" />
      <div className="mx-auto grid max-w-[1400px] gap-12 px-5 py-16 md:grid-cols-[1.4fr_1fr_1fr] md:px-10 md:py-20">
        <div>
          <Image src="/brand/logo.png" alt="Velora Concept — Furniture & Living" width={900} height={800} className="h-auto w-56" />
          <p className="mt-8 max-w-sm text-sm leading-relaxed text-cream/60">
            Mobilyayı satın almadan önce kendi odanızda, gerçek ölçüleriyle görün.
          </p>
        </div>
        <div>
          <p className="eyebrow !text-cream/40">Keşfet</p>
          <ul className="mt-5 space-y-3 text-sm">
            <li><Link className="hover:text-accent" href="/koleksiyon">Koleksiyon</Link></li>
            <li><Link className="hover:text-accent" href="/evinde-dene">Evinde Dene</Link></li>
            <li><Link className="hover:text-accent" href="/#nasil-calisir">Nasıl Çalışır</Link></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow !text-cream/40">İletişim</p>
          <ul className="mt-5 space-y-3 text-sm">
            <li><Link className="hover:text-accent" href="/teklif">Teklif isteyin</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-cream/10">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-2 px-5 py-6 text-xs text-cream/40 md:flex-row md:items-center md:justify-between md:px-10">
          <span>© Velora Concept</span>
          <span>Ölçüler katalog değerleridir; 3D görünümler temsilîdir.</span>
        </div>
      </div>
    </footer>
  );
}
