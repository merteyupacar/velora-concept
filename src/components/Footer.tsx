"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { firma } from "@/lib/firma";
import { yasalBasliklar, yardimBasliklar } from "@/lib/yasal";

const KATEGORILER = ["Gardırop", "Konsol", "Kahve Köşesi", "Makyaj Masası", "Ayna", "Tablo"];

const GUVENCELER: { baslik: string; alt: string; ikon: React.ReactNode }[] = [
  {
    baslik: "Gerçek ölçüde 3D ve AR",
    alt: "Almadan önce odanızda görün",
    ikon: <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Zm0 0v18M4 7.5l8 4.5 8-4.5" />,
  },
  {
    baslik: "PayTR ile güvenli ödeme",
    alt: "3D Secure · 256-bit SSL",
    ikon: <path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5V11Zm7 4v2" />,
  },
  {
    baslik: "14 gün cayma hakkı",
    alt: "Koşulsuz iade güvencesi",
    ikon: <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4M12 8v4l3 2" />,
  },
  {
    baslik: "2 yıl garanti",
    alt: "Teslimat ve montaj desteği",
    ikon: <path d="M12 3 5 6v5c0 4.5 3 8.5 7 10 4-1.5 7-5.5 7-10V6l-7-3Zm-3 9 2 2 4-4" />,
  },
];

function Baslik({ children }: { children: React.ReactNode }) {
  return <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[#d8b878]">{children}</p>;
}

function Baglanti({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="text-sm text-cream/65 transition-colors hover:text-[#e9cf98]">
        {children}
      </Link>
    </li>
  );
}

/** Kart logoları: harici görsel yerine yazı rozetleri (marka renklerine sadık, hafif). */
function KartRozetleri() {
  const rozet = "grid h-8 min-w-[3.25rem] place-items-center rounded-md bg-white px-2 shadow-sm";
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Kabul edilen kartlar">
      <span className={rozet} title="Visa">
        <span className="text-[0.8rem] font-black italic tracking-tight text-[#1a1f71]">VISA</span>
      </span>
      <span className={rozet} title="Mastercard">
        <svg viewBox="0 0 38 24" className="h-5 w-auto" aria-hidden>
          <circle cx="14" cy="12" r="8" fill="#eb001b" />
          <circle cx="24" cy="12" r="8" fill="#f79e1b" />
          <path d="M19 5.7a8 8 0 0 1 0 12.6 8 8 0 0 1 0-12.6Z" fill="#ff5f00" />
        </svg>
      </span>
      <span className={rozet} title="TROY">
        <span className="text-[0.78rem] font-extrabold tracking-wide text-[#0a8f8a]">troy</span>
      </span>
      <span className={rozet} title="American Express">
        <span className="text-[0.62rem] font-extrabold tracking-wide text-[#2e77bc]">AMEX</span>
      </span>
      <span className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-md border border-[#d8b878]/40 px-2.5 text-[0.7rem] font-semibold text-[#e9cf98]">
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5V11Z" />
        </svg>
        PayTR Güvenli Ödeme
      </span>
    </div>
  );
}

export function Footer() {
  const pathname = usePathname();
  // Stüdyo tam ekran bir çalışma alanıdır; altbilgi gösterilmez.
  if (pathname.startsWith("/evinde-dene") || pathname.startsWith("/admin")) return null;

  const iletisim = [
    firma.telefon && { ad: firma.telefon, href: `tel:${firma.telefon.replace(/\s/g, "")}` },
    firma.eposta && { ad: firma.eposta, href: `mailto:${firma.eposta}` },
  ].filter(Boolean) as { ad: string; href: string }[];

  return (
    <footer className="on-dark relative overflow-hidden bg-ink text-cream">
      <div aria-hidden className="gold-rule" />
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[60rem] -translate-x-1/2 rounded-full bg-[#c79a5c]/10 blur-3xl" />

      {/* Güvence şeridi */}
      <div className="relative border-b border-cream/10">
        <ul className="mx-auto grid max-w-[1400px] grid-cols-2 gap-x-4 gap-y-6 px-5 py-8 md:px-10 lg:grid-cols-4">
          {GUVENCELER.map((g) => (
            <li key={g.baslik} className="flex items-center gap-3.5">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#d8b878]/35 bg-[#d8b878]/10 text-[#e9cf98]">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {g.ikon}
                </svg>
              </span>
              <span>
                <span className="block text-sm font-semibold leading-tight">{g.baslik}</span>
                <span className="mt-0.5 block text-xs text-cream/50">{g.alt}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Ana sütunlar */}
      <div className="relative mx-auto grid max-w-[1400px] gap-12 px-5 py-14 md:px-10 md:py-20 lg:grid-cols-[1.35fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <Image src="/brand/logo.png" alt="Velora Concept — Furniture & Living" width={900} height={800} className="h-auto w-48" />
          <p className="mt-7 text-sm leading-relaxed text-cream/60">
            Mobilyayı satın almadan önce kendi odanızda, gerçek ölçüleriyle görün. Tasarlayın, deneyin, gönül rahatlığıyla sahip olun.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/evinde-dene?mod=oda" className="btn btn-accent !px-5 !py-2.5 text-sm">
              Odamda Dene
            </Link>
            <Link href="/satis-sonrasi" className="inline-flex items-center rounded-full border border-cream/20 px-5 py-2.5 text-sm font-semibold transition-colors hover:border-[#d8b878] hover:text-[#e9cf98]">
              Destek
            </Link>
          </div>
          {iletisim.length > 0 && (
            <ul className="mt-7 space-y-2">
              {iletisim.map((i) => (
                <li key={i.href}>
                  <a href={i.href} className="text-sm text-cream/75 hover:text-[#e9cf98]">
                    {i.ad}
                  </a>
                </li>
              ))}
            </ul>
          )}
          {firma.adres && <p className="mt-3 text-xs leading-relaxed text-cream/45">{firma.adres}</p>}
        </div>

        <div className="grid grid-cols-2 gap-10 sm:grid-cols-3 lg:col-span-3">
          <nav aria-label="Koleksiyon">
            <Baslik>Koleksiyon</Baslik>
            <ul className="mt-5 space-y-3">
              <Baglanti href="/koleksiyon">Tüm Ürünler</Baglanti>
              {KATEGORILER.map((k) => (
                <Baglanti key={k} href={`/koleksiyon?kategori=${encodeURIComponent(k)}`}>
                  {k}
                </Baglanti>
              ))}
              <Baglanti href="/evinde-dene">Odamda Dene</Baglanti>
              <Baglanti href="/#nasil-calisir">Nasıl Çalışır</Baglanti>
            </ul>
          </nav>
          <nav aria-label="Yardım">
            <Baslik>Satış Sonrası & Yardım</Baslik>
            <ul className="mt-5 space-y-3">
              {yardimBasliklar.map((y) => (
                <Baglanti key={y.href} href={y.href}>
                  {y.ad}
                </Baglanti>
              ))}
              <Baglanti href="/teklif">Sepetim</Baglanti>
            </ul>
          </nav>
          <nav aria-label="Yasal" className="col-span-2 sm:col-span-1">
            <Baslik>Yasal</Baslik>
            <ul className="mt-5 space-y-3">
              {yasalBasliklar.map((y) => (
                <Baglanti key={y.slug} href={`/yasal/${y.slug}`}>
                  {y.ad}
                </Baglanti>
              ))}
            </ul>
          </nav>
        </div>
      </div>

      {/* Ödeme ve telif */}
      <div className="relative border-t border-cream/10">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-5 px-5 py-7 md:px-10 lg:flex-row lg:items-center lg:justify-between">
          <KartRozetleri />
          <p className="text-xs leading-relaxed text-cream/45">
            Kart bilgileriniz PayTR altyapısında 3D Secure ile işlenir; tarafımızca görülmez ve saklanmaz.
          </p>
        </div>
        <div className="mx-auto flex max-w-[1400px] flex-col gap-2 border-t border-cream/5 px-5 py-5 text-[0.7rem] text-cream/40 md:flex-row md:items-center md:justify-between md:px-10">
          <span>© {firma.unvan || firma.marka}. Tüm hakları saklıdır.</span>
          <span>Ölçüler katalog değerleridir; 3D görünümler temsilîdir.</span>
        </div>
      </div>
    </footer>
  );
}
