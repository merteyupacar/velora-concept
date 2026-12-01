import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type CSSProperties } from "react";
import { getProduct, getProducts } from "@/lib/data";
import { formatDims, type Product } from "@/lib/products";
import { defaultStory, stories, type Story, type StoryFeature } from "@/lib/stories";
import { ModelViewer } from "@/components/ModelViewer";
import { AddToSelection } from "@/components/AddToSelection";
import { Reveal } from "@/components/Reveal";
import { ArrowRight, Camera, Cube, Phone, Ruler, Scan } from "@/components/icons";

export async function generateStaticParams() {
  const products = await getProducts();
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/urun/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return { title: "Ürün bulunamadı" };
  return {
    title: `${p.name} (${p.code})`,
    description: p.description,
    openGraph: { images: [p.image_url], title: `${p.name} · Velora Concept`, description: p.description },
  };
}

export default function ProductPage({ params }: PageProps<"/urun/[slug]">) {
  return (
    <Suspense fallback={<div className="min-h-[70vh]" />}>
      <ProductContent params={params} />
    </Suspense>
  );
}

/* ------------------------------------------------------------------ */

/** *yıldız* arasındaki sözcükleri vurgular. */
function Statement({ text }: { text: string }) {
  return (
    <>
      {text.split("*").map((part, i) => (i % 2 === 1 ? <em key={i}>{part}</em> : <span key={i}>{part}</span>))}
    </>
  );
}

function FeatureImage({ product, feature, sizes }: { product: Product; feature: StoryFeature; sizes: string }) {
  const src = feature.image === "detail" && product.detail_image_url ? product.detail_image_url : product.image_url;
  return (
    <div className="relative h-full w-full overflow-hidden">
      <Image
        src={src}
        alt={`${product.name} — ${feature.title}`}
        fill
        sizes={sizes}
        className="scroll-pan object-cover"
        style={{ objectPosition: feature.position, scale: String(feature.zoom * 1.12), transformOrigin: feature.position }}
      />
    </div>
  );
}

/** Ölçekli ön ve yan görünüş çizimi; 170 cm'lik insan figürü ölçü hissi verir. */
function Schematic({ p }: { p: Product }) {
  const s = 300 / Math.max(p.height_cm, 185);
  const ground = 340;
  const pad = 40;
  const personX = pad + 22;
  const fx = personX + 70;
  const fw = p.width_cm * s;
  const fh = p.height_cm * s;
  const sx = fx + fw + 90;
  const sw = p.depth_cm * s;
  const total = sx + sw + pad + 30;
  const ph = 170 * s;
  const dim = "stroke-current opacity-50";
  return (
    <svg viewBox={`0 0 ${total} 400`} className="h-auto w-full max-w-3xl" role="img" aria-label={`${p.name} ölçü çizimi: ${formatDims(p)}`}>
      <line x1={pad - 20} y1={ground} x2={total - pad + 20} y2={ground} className="stroke-current opacity-30" strokeWidth="1" />
      {/* insan figürü */}
      <g className="stroke-current opacity-40" strokeWidth="1.6" fill="none" strokeLinecap="round">
        <circle cx={personX} cy={ground - ph + 9 * s} r={9 * s} />
        <path d={`M${personX} ${ground - ph + 18 * s} V${ground - ph * 0.42} M${personX} ${ground - ph * 0.42} L${personX - 11 * s} ${ground} M${personX} ${ground - ph * 0.42} L${personX + 11 * s} ${ground} M${personX - 16 * s} ${ground - ph * 0.62} L${personX} ${ground - ph + 32 * s} L${personX + 16 * s} ${ground - ph * 0.62}`} />
      </g>
      <text x={personX} y={ground + 22} textAnchor="middle" className="fill-current text-[11px] opacity-50">170 cm</text>

      {/* ön görünüş */}
      <rect x={fx} y={ground - fh} width={fw} height={fh} rx="2" className="fill-current opacity-[0.07]" />
      <rect x={fx} y={ground - fh} width={fw} height={fh} rx="2" fill="none" className="stroke-current" strokeWidth="1.6" />
      <line x1={fx} y1={ground + 14} x2={fx + fw} y2={ground + 14} className={dim} strokeWidth="1" />
      <text x={fx + fw / 2} y={ground + 34} textAnchor="middle" className="fill-current text-[13px] font-semibold">{p.width_cm} cm</text>
      <line x1={fx + fw + 14} y1={ground - fh} x2={fx + fw + 14} y2={ground} className={dim} strokeWidth="1" />
      <text x={fx + fw + 22} y={ground - fh / 2 + 4} className="fill-current text-[13px] font-semibold">{p.height_cm} cm</text>
      <text x={fx} y={ground - fh - 10} className="fill-current text-[10px] uppercase tracking-[0.2em] opacity-50">Ön</text>

      {/* yan görünüş */}
      <rect x={sx} y={ground - fh} width={sw} height={fh} rx="2" className="fill-current opacity-[0.07]" />
      <rect x={sx} y={ground - fh} width={sw} height={fh} rx="2" fill="none" className="stroke-current" strokeWidth="1.6" />
      <line x1={sx} y1={ground + 14} x2={sx + sw} y2={ground + 14} className={dim} strokeWidth="1" />
      <text x={sx + sw / 2} y={ground + 34} textAnchor="middle" className="fill-current text-[13px] font-semibold">{p.depth_cm} cm</text>
      <text x={sx} y={ground - fh - 10} className="fill-current text-[10px] uppercase tracking-[0.2em] opacity-50">Yan</text>
    </svg>
  );
}

const tryModes = [
  { icon: Phone, title: "Canlı AR", text: "Telefon kameranızla, gerçek ölçüsünde." },
  { icon: Scan, title: "3D tarama", text: "Odanızın taramasının içinde." },
  { icon: Camera, title: "Fotoğraf", text: "Tek bir oda fotoğrafıyla." },
  { icon: Ruler, title: "Ölçülerle", text: "En, boy ve tavan yüksekliğiyle." },
];

async function ProductContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [product, all] = await Promise.all([getProduct(slug), getProducts()]);
  if (!product) notFound();

  const story: Story = stories[product.slug] ?? defaultStory;
  const idx = all.findIndex((p) => p.slug === product.slug);
  const next = all.length > 1 ? all[(idx + 1) % all.length] : null;
  const nextStory = next ? stories[next.slug] ?? defaultStory : defaultStory;

  const theme = {
    "--p-bg": story.bg,
    "--p-fg": story.fg,
    "--p-muted": story.muted,
    "--p-accent": story.accent,
    "--p-surface": story.surface,
  } as CSSProperties;

  const canTry = Boolean(product.model_url);
  const unknown = product.unknown_dims ?? [];
  const dimRows = (
    [
      ["width", "Genişlik", product.width_cm],
      ["height", "Yükseklik", product.height_cm],
      ["depth", "Derinlik", product.depth_cm],
    ] as const
  ).filter(([k]) => !unknown.includes(k));
  const numbers = story.numbers.length
    ? story.numbers
    : dimRows.map(([, label, v]) => ({ value: String(v), unit: "cm", label: label.toLocaleLowerCase("tr") }));
  const sections = [
    ["#genel", "Genel Bakış"],
    ...(story.features.length ? [["#detaylar", "Detaylar"]] : []),
    ["#olculer", "Ölçüler"],
    ...(product.model_url ? [["#uc-boyut", "3D ve AR"]] : []),
  ];

  return (
    <div className="pp" style={theme}>
      {/* ───────── Ürün alt menüsü ───────── */}
      <div className="pp pp-line sticky top-[4.5rem] z-30 border-b backdrop-blur-md" style={{ background: `color-mix(in srgb, ${story.bg} 86%, transparent)` }}>
        <div className="mx-auto flex h-13 max-w-[1400px] items-center justify-between gap-4 px-5 py-2.5 md:px-10">
          <p className="display truncate text-xl">{product.name}</p>
          <nav className="hidden items-center gap-7 text-xs font-semibold md:flex" aria-label="Ürün bölümleri">
            {sections.map(([href, label]) => (
              <a key={href} href={href} className="pp-muted transition-colors hover:text-[var(--p-fg)]">
                {label}
              </a>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            {canTry ? (
              <Link href={`/evinde-dene?urun=${product.slug}`} className="btn btn-sm pp-btn">
                <Cube width={15} height={15} />
                <span className="hidden sm:inline">Evimde Dene</span>
                <span className="sm:hidden">Dene</span>
              </Link>
            ) : (
              <a href="#teklif" className="btn btn-sm pp-btn">
                Teklif İste
              </a>
            )}
          </div>
        </div>
      </div>

      {/* ───────── Kahraman ───────── */}
      <section id="genel" className="scroll-mt-32 overflow-hidden px-5 pt-14 text-center md:px-10 md:pt-24">
        <p className="eyebrow rise !text-[var(--p-accent)]">
          {product.category} · {product.code}
        </p>
        <h1 className="display rise mx-auto mt-5 max-w-5xl text-[3.4rem] leading-[0.95] sm:text-8xl lg:text-[9.5rem]" style={{ ["--rise-delay" as string]: "80ms" }}>
          {product.name}
        </h1>
        <p className="display rise pp-muted mx-auto mt-6 max-w-2xl text-2xl italic md:text-4xl" style={{ ["--rise-delay" as string]: "180ms" }}>
          {story.headline || product.tagline}
        </p>
        <div className="rise mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row" style={{ ["--rise-delay" as string]: "280ms" }}>
          {canTry ? (
            <Link href={`/evinde-dene?urun=${product.slug}`} className="btn pp-btn">
              Evimde Dene
              <ArrowRight />
            </Link>
          ) : (
            <a href="#olculer" className="btn pp-btn">
              Ölçüleri Gör
              <ArrowRight />
            </a>
          )}
          <a href="#teklif" className="btn pp-btn-ghost">
            Teklif İste
          </a>
        </div>

        <div className="scroll-grow mx-auto mt-14 max-w-5xl md:mt-20">
          <div className="overflow-hidden rounded-[2rem] md:rounded-[3rem]">
            <Image
              src={product.image_url}
              alt={product.name}
              width={product.image_width}
              height={product.image_height}
              priority
              sizes="(min-width: 1100px) 1024px, 100vw"
              className="h-auto max-h-[92vh] w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* ───────── Anlatım ───────── */}
      <section className="mx-auto max-w-6xl px-5 py-24 md:px-10 md:py-40">
        <p className="display pp-statement scroll-rise text-[2.1rem] leading-[1.12] md:text-6xl lg:text-7xl">
          <Statement text={story.statement || product.description || story.headline || product.tagline || product.name} />
        </p>
      </section>

      {/* ───────── Rakamlarla ───────── */}
      <section className="mx-auto max-w-[1400px] px-5 md:px-10">
        <div className="pp-line grid grid-cols-2 border-t lg:grid-cols-4">
          {numbers.map((n, i) => (
            <Reveal key={n.label} delay={i * 90} className={`pp-line border-b py-10 md:py-14 ${i % 2 === 0 ? "pr-4" : "pl-4 lg:pl-0"} lg:border-b-0 lg:pr-6`}>
              <p className="display text-7xl md:text-8xl lg:text-9xl">
                {n.value}
                {n.unit && <span className="pp-muted ml-1.5 text-2xl md:text-3xl">{n.unit}</span>}
              </p>
              <p className="pp-muted mt-3 max-w-[14rem] text-sm leading-snug">{n.label}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ───────── Detaylar ───────── */}
      {story.features.length === 0 && product.detail_image_url && (
        <section className="px-5 pb-24 pt-24 md:px-10 md:pb-40 md:pt-40">
          <div className="pp-surface mx-auto max-w-[1400px] overflow-hidden rounded-[2rem] md:rounded-[2.75rem]">
            <div className="relative aspect-[4/3] md:aspect-[16/9]">
              <Image
                src={product.detail_image_url}
                alt={`${product.name} detay`}
                fill
                sizes="(min-width: 1400px) 1400px, 100vw"
                className="scroll-pan object-cover"
                style={{ scale: "1.1" }}
              />
            </div>
          </div>
          <p className="eyebrow mx-auto mt-6 max-w-[1400px] !text-[var(--p-accent)]">Yakından · {product.name}</p>
        </section>
      )}

      {story.features.length > 0 && (
        <section id="detaylar" className="scroll-mt-32 space-y-5 px-5 py-24 md:space-y-8 md:px-10 md:py-40">
          {story.features.map((f, i) => (
            <article key={f.title} className="pp-surface mx-auto grid max-w-[1400px] overflow-hidden rounded-[2rem] md:rounded-[2.75rem] lg:grid-cols-2">
              <div className={`relative aspect-[4/3] lg:aspect-auto lg:min-h-[78vh] ${i % 2 === 1 ? "lg:order-2" : ""}`}>
                <FeatureImage product={product} feature={f} sizes="(min-width: 1024px) 50vw, 100vw" />
              </div>
              <div className="flex flex-col justify-center p-8 md:p-16 lg:p-20">
                <Reveal>
                  <p className="eyebrow !text-[var(--p-accent)]">
                    {String(i + 1).padStart(2, "0")} — {f.eyebrow}
                  </p>
                  <h2 className="display mt-5 text-5xl leading-[1.02] md:text-7xl">{f.title}</h2>
                  <p className="pp-muted mt-6 max-w-md text-lg leading-relaxed">{f.text}</p>
                </Reveal>
              </div>
            </article>
          ))}
        </section>
      )}

      {/* ───────── Ölçüler ───────── */}
      <section id="olculer" className="scroll-mt-32 mx-auto max-w-[1400px] px-5 pb-24 md:px-10 md:pb-40">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:items-end">
          <Reveal>
            <p className="eyebrow !text-[var(--p-accent)]">Ölçüler</p>
            <h2 className="display mt-4 text-5xl md:text-7xl">Yerini önceden bilin.</h2>
            <dl className="pp-line mt-10 divide-y border-y [&>div]:border-[inherit]">
              {product.dims_note ? (
                <div className="pp-line py-4">
                  <dt className="sr-only">Ölçüler</dt>
                  <dd className="text-base font-medium leading-relaxed">
                    {product.dims_note.split(/\s*[;|]\s*/).map((line) => (
                      <span key={line} className="block py-0.5">{line}</span>
                    ))}
                  </dd>
                </div>
              ) : null}
              {dimRows.map(([k, label, v]) => (
                <div key={k} className="pp-line flex items-baseline justify-between py-4">
                  <dt className="pp-muted text-sm">{label}</dt>
                  <dd className="display text-3xl tabular-nums">{v} cm</dd>
                </div>
              ))}
              {product.materials.length > 0 && (
                <div className="pp-line flex items-start justify-between gap-6 py-4">
                  <dt className="pp-muted text-sm">Malzeme</dt>
                  <dd className="text-right text-sm font-medium leading-relaxed">
                    {product.materials.map((m) => (
                      <span key={m} className="block">{m}</span>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          </Reveal>
          <Reveal delay={120} className="pp-surface flex justify-center rounded-[2rem] p-6 md:rounded-[2.75rem] md:p-12">
            <Schematic p={product} />
          </Reveal>
        </div>
      </section>

      {/* ───────── 3D ve AR ───────── */}
      {product.model_url && (
        <section id="uc-boyut" className="scroll-mt-32 px-5 pb-24 md:px-10 md:pb-40">
          <div className="mx-auto max-w-[1400px] overflow-hidden rounded-[2rem] bg-gradient-to-b from-[#efe5d5] to-[#d6c5ad] text-ink md:rounded-[2.75rem]">
            <div className="px-8 pt-12 text-center md:pt-20">
              <p className="eyebrow !text-accent-deep">3D ve AR</p>
              <h2 className="display mx-auto mt-4 max-w-3xl text-5xl md:text-7xl">
                Her açıdan bakın. Sonra <em>odanıza</em> koyun.
              </h2>
              <p className="mx-auto mt-5 max-w-xl text-cocoa/75">
                Modeli sürükleyerek döndürün. Telefonunuzda “Odanda Gör” düğmesiyle {product.name} gerçek ölçüsünde
                ({formatDims(product)}) {product.mount === "wall" ? "duvarınıza" : "zemininize"} yerleşir.
              </p>
            </div>
            <ModelViewer
              src={product.model_url}
              alt={`${product.name} 3D model`}
              className="h-[62vh] min-h-[420px] w-full md:h-[78vh]"
              autoRotate={product.depth_cm > 15}
              orbit={product.depth_cm > 15 ? "-28deg 76deg auto" : "-14deg 84deg auto"}
              placement={product.mount === "wall" ? "wall" : "floor"}
            />
          </div>
        </section>
      )}

      {/* ───────── Evinde dene + teklif ───────── */}
      <section id="teklif" className="scroll-mt-32 px-5 pb-24 md:px-10 md:pb-32">
        <div className="on-dark mx-auto max-w-[1400px] overflow-hidden rounded-[2rem] bg-ink text-cream ring-1 ring-[#cfa66a]/30 md:rounded-[2.75rem]">
          <div className="grid gap-12 p-8 md:p-16 lg:grid-cols-2 lg:items-center lg:p-20">
            <Reveal>
              <p className="eyebrow !text-accent">{canTry ? "Evinde Dene" : "Teklif"}</p>
              <h2 className="display mt-4 text-5xl md:text-7xl">
                {product.name}, <em>sizin</em> odanızda.
              </h2>
              <p className="mt-5 max-w-lg leading-relaxed text-cream/60">
                {canTry
                  ? "Karar vermeden önce odanıza yerleştirin; sığıyor mu, yakışıyor mu, kendi gözünüzle görün. Sonra aynı seçki için teklifinizi isteyin."
                  : "Bu parçanın 3D modeli hazırlanıyor; yakında kendi odanızda deneyebileceksiniz. Şimdiden teklif listenize ekleyebilir, fiyat ve teslim bilgisi isteyebilirsiniz."}
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                {canTry ? (
                  <Link href={`/evinde-dene?urun=${product.slug}`} className="btn btn-accent">
                    <Cube />
                    Bu Ürünü Evimde Dene
                  </Link>
                ) : null}
                <Link href="/teklif" className={canTry ? "btn btn-light" : "btn btn-accent"}>
                  Teklif İste
                </Link>
              </div>
              <div className="mt-4 [&_.btn]:border-cream/30 [&_.btn]:text-cream [&_.btn:hover]:bg-cream [&_.btn:hover]:text-ink">
                <AddToSelection slug={product.slug} />
              </div>
              <p className="mt-5 text-xs text-cream/40">Fiyat ve teslim bilgisi için teklif isteyin; size dönüş yapalım.</p>
            </Reveal>
            {canTry ? (
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-cream/12">
              {tryModes.map((m, i) => (
                <Reveal key={m.title} delay={i * 70} className="bg-ink p-6 md:p-8">
                  <m.icon width={22} height={22} className="text-accent" />
                  <p className="display mt-5 text-2xl md:text-3xl">{m.title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-cream/50">{m.text}</p>
                </Reveal>
              ))}
            </div>
            ) : product.detail_image_url ? (
              <div className="relative aspect-[4/3] overflow-hidden rounded-3xl">
                <Image src={product.detail_image_url} alt={`${product.name} detay`} fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* ───────── Sıradaki ürün ───────── */}
      {next && next.slug !== product.slug && (
        <Link
          href={`/urun/${next.slug}`}
          className="group block overflow-hidden"
          style={{ background: nextStory.bg, color: nextStory.fg }}
        >
          <div className="mx-auto grid max-w-[1400px] items-center gap-8 px-5 py-16 md:grid-cols-[1.1fr_0.9fr] md:px-10 md:py-24">
            <div>
              <p className="eyebrow" style={{ color: nextStory.accent }}>Sıradaki</p>
              <p className="display mt-4 text-6xl transition-transform duration-700 group-hover:translate-x-3 md:text-8xl">
                {next.name}
              </p>
              <p className="mt-5 flex items-center gap-2 text-sm font-semibold" style={{ color: nextStory.muted }}>
                {nextStory.headline || next.tagline} <ArrowRight width={16} height={16} />
              </p>
            </div>
            <div className="relative aspect-[16/10] overflow-hidden rounded-[2rem]">
              <Image
                src={next.image_url}
                alt={next.name}
                fill
                sizes="(min-width: 768px) 45vw, 100vw"
                className="object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-105"
              />
            </div>
          </div>
        </Link>
      )}
    </div>
  );
}
