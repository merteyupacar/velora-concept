import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { yasalSayfalar, yasalBasliklar, yardimBasliklar } from "@/lib/yasal";

export function generateStaticParams() {
  return Object.keys(yasalSayfalar()).map((sayfa) => ({ sayfa }));
}

export async function generateMetadata({ params }: PageProps<"/yasal/[sayfa]">): Promise<Metadata> {
  const { sayfa } = await params;
  const s = yasalSayfalar()[sayfa];
  return s ? { title: s.baslik, description: s.ozet } : { title: "Sayfa bulunamadı" };
}

export default async function YasalSayfa({ params }: PageProps<"/yasal/[sayfa]">) {
  const { sayfa } = await params;
  const s = yasalSayfalar()[sayfa];
  if (!s) notFound();
  const diger = [...yardimBasliklar.map((y) => ({ href: y.href, ad: y.ad })), ...yasalBasliklar.map((y) => ({ href: `/yasal/${y.slug}`, ad: y.ad }))];

  return (
    <div className="mx-auto grid max-w-[1200px] gap-12 px-5 pb-24 pt-12 md:px-10 md:pt-20 lg:grid-cols-[1fr_260px]">
      <article>
        <p className="eyebrow">Velora Concept</p>
        <h1 className="display mt-3 text-5xl md:text-6xl">{s.baslik}</h1>
        <p className="mt-4 max-w-2xl text-cocoa/75">{s.ozet}</p>
        <div className="gold-rule mt-8 w-32" />
        <div className="mt-10 space-y-9">
          {s.bolumler.map((b, i) => (
            <section key={i}>
              {b.baslik && <h2 className="text-lg font-bold">{b.baslik}</h2>}
              {b.paragraflar?.map((p, k) => (
                <p key={k} className="mt-3 max-w-3xl leading-relaxed text-cocoa/85">
                  {p}
                </p>
              ))}
              {b.maddeler && (
                <ul className="mt-3 max-w-3xl space-y-2">
                  {b.maddeler.map((m, k) => (
                    <li key={k} className="flex gap-3 leading-relaxed text-cocoa/85">
                      <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      {m}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </article>
      <aside className="lg:sticky lg:top-28 lg:self-start">
        <p className="eyebrow">Diğer sayfalar</p>
        <ul className="mt-4 space-y-1">
          {diger.map((d) => (
            <li key={d.href}>
              <Link href={d.href} className="block rounded-xl px-3 py-2 text-sm font-medium text-cocoa transition-colors hover:bg-sand hover:text-accent">
                {d.ad}
              </Link>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
