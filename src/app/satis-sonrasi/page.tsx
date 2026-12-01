import type { Metadata } from "next";
import Link from "next/link";
import { DestekFormu } from "@/components/DestekFormu";
import { yardimBasliklar } from "@/lib/yasal";

export const metadata: Metadata = {
  title: "Satış Sonrası Destek",
  description: "Teslimat, montaj, garanti, iade ve değişim talepleriniz için bize ulaşın.",
};

export default function SatisSonrasi() {
  return (
    <div className="mx-auto grid max-w-[1200px] gap-12 px-5 pb-24 pt-12 md:px-10 md:pt-20 lg:grid-cols-[0.9fr_1.1fr]">
      <div>
        <p className="eyebrow rise">Yardım</p>
        <h1 className="display rise mt-3 text-5xl md:text-7xl">
          Satış sonrası <em>destek</em>
        </h1>
        <p className="rise mt-5 max-w-md leading-relaxed text-cocoa/75">
          Teslimat, montaj, garanti, iade ya da değişim; her konuda talebinizi bırakın, en kısa sürede size dönelim.
        </p>
        <ul className="mt-10 space-y-2">
          {yardimBasliklar
            .filter((y) => y.href !== "/satis-sonrasi")
            .map((y) => (
              <li key={y.href}>
                <Link href={y.href} className="flex items-center justify-between rounded-2xl border border-[#e2d3bb] bg-white/70 px-5 py-4 text-sm font-semibold transition-colors hover:border-accent hover:text-accent">
                  {y.ad} <span aria-hidden>→</span>
                </Link>
              </li>
            ))}
        </ul>
      </div>
      <DestekFormu />
    </div>
  );
}
