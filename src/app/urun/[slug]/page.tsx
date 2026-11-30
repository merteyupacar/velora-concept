import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getProduct, getProducts } from "@/lib/data";
import { formatDims } from "@/lib/products";
import { ModelViewer } from "@/components/ModelViewer";
import { AddToSelection } from "@/components/AddToSelection";
import { ProductCard } from "@/components/ProductCard";
import { Reveal } from "@/components/Reveal";
import { ArrowRight, Cube } from "@/components/icons";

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

async function ProductContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [product, all] = await Promise.all([getProduct(slug), getProducts()]);
  if (!product) notFound();
  const others = all.filter((p) => p.slug !== product.slug).slice(0, 2);

  const specs: [string, string][] = [
    ["Genişlik", `${product.width_cm} cm`],
    ["Yükseklik", `${product.height_cm} cm`],
    ["Derinlik", `${product.depth_cm} cm`],
  ];

  return (
    <div className="mx-auto max-w-[1400px] px-5 pb-24 pt-8 md:px-10 md:pb-32 md:pt-12">
      <nav className="flex items-center gap-2 text-xs font-medium text-clay" aria-label="Sayfa yolu">
        <Link href="/" className="hover:text-accent">Ana Sayfa</Link>
        <span>/</span>
        <Link href="/koleksiyon" className="hover:text-accent">Koleksiyon</Link>
        <span>/</span>
        <span className="text-ink">{product.name}</span>
      </nav>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16">
        {/* Görseller */}
        <div className="space-y-5">
          <div className="rise overflow-hidden rounded-[2rem] bg-sand">
            <Image
              src={product.image_url}
              alt={product.name}
              width={product.image_width}
              height={product.image_height}
              priority
              sizes="(min-width: 1024px) 56vw, 100vw"
              className="h-auto max-h-[82vh] w-full object-cover"
            />
          </div>
          {product.detail_image_url && (
            <div className="relative aspect-[16/9] overflow-hidden rounded-[2rem] bg-sand">
              <Image
                src={product.detail_image_url}
                alt={`${product.name} detay`}
                fill
                sizes="(min-width: 1024px) 56vw, 100vw"
                className="object-cover"
              />
            </div>
          )}
        </div>

        {/* Bilgi */}
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="eyebrow rise flex items-center gap-3">
            <span className="rounded-full bg-ink px-2.5 py-1 text-[0.65rem] tracking-[0.18em] text-cream">{product.code}</span>
            {product.category}
          </p>
          <h1 className="display rise mt-5 text-5xl md:text-7xl" style={{ ["--rise-delay" as string]: "80ms" }}>
            {product.name}
          </h1>
          <p className="rise mt-6 text-[1.05rem] leading-relaxed text-cocoa/85" style={{ ["--rise-delay" as string]: "160ms" }}>
            {product.description}
          </p>

          <dl className="mt-9 divide-y divide-ink/12 border-y border-ink/12">
            {specs.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between py-3.5">
                <dt className="text-sm font-semibold">{k}</dt>
                <dd className="text-sm tabular-nums text-cocoa">{v}</dd>
              </div>
            ))}
            {product.materials.length > 0 && (
              <div className="flex items-start justify-between gap-6 py-3.5">
                <dt className="text-sm font-semibold">Malzeme</dt>
                <dd className="text-right text-sm text-cocoa">
                  {product.materials.map((m) => (
                    <span key={m} className="block">{m}</span>
                  ))}
                </dd>
              </div>
            )}
          </dl>

          <div className="mt-9 flex flex-col gap-3">
            <Link href={`/evinde-dene?urun=${product.slug}`} className="btn btn-accent w-full">
              <Cube />
              Bu Ürünü Evimde Dene
            </Link>
            <div className="flex flex-col gap-3 sm:flex-row">
              <AddToSelection slug={product.slug} />
              <Link href="/teklif" className="btn btn-primary w-full sm:flex-1">
                Teklif İste
              </Link>
            </div>
          </div>
          <p className="mt-5 text-xs leading-relaxed text-clay">
            Fiyat ve teslim bilgisi için teklif isteyin; seçtiğiniz parçalarla birlikte size dönüş yapalım.
          </p>
        </div>
      </div>

      {/* 3D / AR */}
      {product.model_url && (
        <section id="uc-boyut" className="mt-20 scroll-mt-24 overflow-hidden rounded-[2.2rem] bg-ink text-cream md:mt-28">
          <div className="grid lg:grid-cols-[0.8fr_1.2fr]">
            <div className="flex flex-col justify-center p-8 md:p-14">
              <p className="eyebrow !text-accent">3D &amp; AR</p>
              <h2 className="display mt-4 text-4xl md:text-6xl">
                Her açıdan bakın. Sonra <em>odanıza</em> koyun.
              </h2>
              <p className="mt-5 leading-relaxed text-cream/60">
                Modeli sürükleyerek döndürün, yakınlaştırın. Telefonunuzda “Odanda Gör” düğmesiyle
                {" "}{product.name} gerçek ölçüsünde ({formatDims(product)}) zemininize yerleşir.
              </p>
              <Link href={`/evinde-dene?urun=${product.slug}`} className="btn btn-light mt-8 self-start">
                Oda Stüdyosunda Aç
                <ArrowRight />
              </Link>
            </div>
            <div className="bg-gradient-to-b from-[#efe5d5] to-[#d9c9b2]">
              <ModelViewer
                src={product.model_url}
                alt={`${product.name} 3D model`}
                className="aspect-square w-full sm:aspect-[4/3]"
              />
            </div>
          </div>
        </section>
      )}

      {/* Diğerleri */}
      {others.length > 0 && (
        <section className="mt-24 md:mt-32">
          <Reveal>
            <p className="eyebrow">Koleksiyondan</p>
            <h2 className="display mt-4 text-5xl md:text-6xl">Birlikte güzel durur</h2>
          </Reveal>
          <div className="mt-12 grid gap-x-8 gap-y-14 sm:grid-cols-2">
            {others.map((p, i) => (
              <Reveal key={p.id} delay={i * 120}>
                <ProductCard product={p} aspect="aspect-[4/3]" />
              </Reveal>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
