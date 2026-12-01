import Image from "next/image";
import Link from "next/link";
import { getProducts } from "@/lib/data";
import { formatDims } from "@/lib/products";
import { ProductCard } from "@/components/ProductCard";
import { Reveal } from "@/components/Reveal";
import { ModelViewer } from "@/components/ModelViewer";
import { ArrowRight, Bag, Camera, Cube, Phone, Ruler, Scan } from "@/components/icons";

const modes = [
  {
    icon: Camera,
    title: "Odamın fotoğrafı",
    text: "Odanızı telefonla çekin ya da bir fotoğraf yükleyin. Mobilyayı fotoğrafınızın içinde, gerçek perspektifiyle görün.",
  },
  {
    icon: Ruler,
    title: "Ölçülerle oda",
    text: "En, boy ve tavan yüksekliğini girin; duvar rengi ve zemini seçin. Sığıp sığmadığını santimiyle görün.",
  },
  {
    icon: Phone,
    title: "Canlı AR",
    text: "Telefon kameranızı odanıza tutun; mobilya gerçek ölçüsüyle zemine ya da duvara yerleşsin.",
  },
  {
    icon: Scan,
    title: "3D oda taraması",
    text: "Odanızın 3D taramasını yükleyin, mobilyaları evinizin dijital ikizine yerleştirin.",
  },
];

const steps = [
  { n: "1", icon: Camera, t: "Odanızı çekin", d: "Telefonla bir fotoğraf çekin ya da yükleyin, odanıza bir ad verin." },
  { n: "2", icon: Cube, t: "Mobilyayı yerleştirin", d: "Sürükleyin, döndürün, duvara asın. Her parça gerçek ölçüsünde." },
  { n: "3", icon: Bag, t: "Beğendiğinizi alın", d: "Odadakileri tek dokunuşla sepete ekleyin, siparişinizi verin." },
];

export default async function Home() {
  const products = await getProducts();
  const hero = products.find((p) => p.slug === "arden-ahsap-konsol") ?? products[0];
  const side = products.find((p) => p.slug === "luna-puf") ?? products[1] ?? products[0];
  const showcase = products.find((p) => p.model_url && p.slug === "luna-puf") ?? products.find((p) => p.model_url);
  const details = products.filter((p) => p.detail_image_url).slice(0, 2);

  return (
    <>
      {/* ───────────── Hero ───────────── */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-[1400px] gap-10 px-5 pb-16 pt-10 md:px-10 md:pb-24 md:pt-16 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:gap-16">
          <div>
            <p className="eyebrow rise flex items-center gap-3">
              <span className="h-px w-10 bg-accent" />
              Furniture &amp; Living
            </p>
            <h1 className="display rise mt-7 text-[3.2rem] sm:text-7xl lg:text-[5.6rem]" style={{ ["--rise-delay" as string]: "80ms" }}>
              Mobilyanızı <em>odanızda</em> görün.
            </h1>
            <p className="rise mt-7 max-w-xl text-[1.05rem] leading-relaxed text-cocoa/80" style={{ ["--rise-delay" as string]: "180ms" }}>
              Odanızın fotoğrafını yükleyin, Velora Concept mobilyalarını gerçek ölçüleriyle içine yerleştirin.
              Beğendiğinizi aynı yerden satın alın.
            </p>
            <div className="rise mt-9 flex flex-col gap-3 sm:flex-row" style={{ ["--rise-delay" as string]: "280ms" }}>
              <Link href="/evinde-dene?mod=oda" className="btn btn-accent">
                <Camera width={17} height={17} />
                Odamın Fotoğrafını Yükle
              </Link>
              <Link href="/koleksiyon" className="btn btn-ghost">
                Koleksiyonu Keşfet
              </Link>
            </div>
            <ol className="rise mt-12 grid max-w-xl gap-3 sm:grid-cols-3" style={{ ["--rise-delay" as string]: "380ms" }}>
              {steps.map((st) => (
                <li key={st.n} className="flex items-start gap-3 rounded-2xl border border-[#d9c3a0]/60 bg-white/60 p-3.5 backdrop-blur sm:flex-col sm:gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#f3dfb1] to-[#c79a5c] text-ink">
                    <st.icon width={16} height={16} />
                  </span>
                  <span>
                    <span className="block text-[0.82rem] font-bold">
                      {st.n}. {st.t}
                    </span>
                    <span className="mt-0.5 block text-[0.74rem] leading-snug text-clay">{st.d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div className="rise relative" style={{ ["--rise-delay" as string]: "200ms" }}>
            <Link href={`/urun/${hero.slug}`} className="group relative block overflow-hidden rounded-[2.2rem] bg-sand">
              <Image
                src={hero.image_url}
                alt={hero.name}
                width={hero.image_width}
                height={hero.image_height}
                priority
                sizes="(min-width: 1024px) 52vw, 100vw"
                className="aspect-[5/5.2] w-full object-cover transition-transform duration-[1600ms] ease-out group-hover:scale-[1.03] sm:aspect-[5/4]"
              />
              <p className="absolute right-5 top-5 rounded-full bg-cream/90 px-3 py-1.5 text-[0.7rem] font-semibold text-ink backdrop-blur">
                {formatDims(hero)}
              </p>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 to-transparent p-6 pt-24 text-right text-cream">
                <p className="text-[0.68rem] font-bold tracking-[0.22em] text-cream/70">{hero.code}</p>
                <p className="display mt-1 text-3xl">{hero.name}</p>
              </div>
            </Link>
            <Link
              href={`/urun/${side.slug}`}
              className="group absolute -bottom-8 -left-3 hidden w-44 overflow-hidden rounded-3xl border-[6px] border-cream bg-sand shadow-2xl shadow-ink/20 sm:block lg:-left-10 lg:w-52"
            >
              <Image
                src={side.image_url}
                alt={side.name}
                width={side.image_width}
                height={side.image_height}
                sizes="210px"
                className="aspect-square w-full object-cover transition-transform duration-1000 group-hover:scale-105"
              />
              <span className="absolute bottom-2 left-2 rounded-full bg-cream/90 px-2.5 py-1 text-[0.62rem] font-bold tracking-wider">
                {side.name}
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* ───────────── Şerit ───────────── */}
      <div className="overflow-hidden border-y border-ink/10 bg-sand/60 py-4" aria-hidden>
        <div className="marquee-track flex w-max gap-12 whitespace-nowrap font-display text-2xl italic text-cocoa/70">
          {Array.from({ length: 2 }).flatMap((_, k) =>
            ["Odanızın fotoğrafıyla", "Gerçek ölçüde", "Duvara asın, yere yerleştirin", "Telefonda AR", "Odalarım", "Tek dokunuşla satın alın"].map(
              (t) => (
                <span key={`${k}-${t}`} className="flex items-center gap-12">
                  {t}
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                </span>
              ),
            ),
          )}
        </div>
      </div>

      {/* ───────────── Koleksiyon ───────────── */}
      <section className="mx-auto max-w-[1400px] px-5 py-20 md:px-10 md:py-32">
        <Reveal className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="eyebrow">Koleksiyon</p>
            <h2 className="display mt-4 max-w-2xl text-5xl md:text-7xl">
              Her parça, bir odanın <em>karakteri.</em>
            </h2>
          </div>
          <Link href="/koleksiyon" className="btn btn-ghost self-start md:self-auto">
            Tümünü Gör ({products.length})
            <ArrowRight />
          </Link>
        </Reveal>

        <div className="mt-14 grid gap-x-8 gap-y-16 sm:grid-cols-2">
          {products.slice(0, 6).map((p, i) => (
            <Reveal key={p.id} delay={(i % 2) * 120} className={i % 2 === 1 ? "sm:mt-24" : ""}>
              <ProductCard product={p} />
            </Reveal>
          ))}
        </div>
      </section>

      {/* ───────────── Nasıl çalışır ───────────── */}
      <section id="nasil-calisir" className="scroll-mt-20 border-y border-[#e2d3bb] bg-gradient-to-b from-sand to-cream">
        <div className="mx-auto max-w-[1400px] px-5 py-20 md:px-10 md:py-28">
          <div className="grid gap-14 lg:grid-cols-2 lg:items-center">
            <Reveal>
              <p className="eyebrow !text-accent">Nasıl çalışır</p>
              <h2 className="display mt-4 text-5xl md:text-7xl">
                Eviniz, <em>sizin</em> showroom&apos;unuz.
              </h2>
              <p className="mt-6 max-w-xl leading-relaxed text-cocoa/75">
                Bir mobilyanın evinize yakışıp yakışmayacağını hayal etmek zorunda değilsiniz. Üç adımda görün, karar verin.
              </p>
              <ol className="mt-10 space-y-3">
                {steps.map((st) => (
                  <li key={st.n} className="flex items-center gap-5 rounded-2xl border border-[#e2d3bb] bg-white/70 p-4 md:p-5">
                    <span className="display grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#f3dfb1] to-[#c79a5c] text-2xl text-ink">
                      {st.n}
                    </span>
                    <div>
                      <p className="text-[1.02rem] font-bold">{st.t}</p>
                      <p className="mt-0.5 text-sm leading-relaxed text-clay">{st.d}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <Link href="/evinde-dene?mod=oda" className="btn btn-accent mt-9">
                Hemen Deneyin
                <ArrowRight />
              </Link>
            </Reveal>

            {showcase?.model_url && (
              <Reveal delay={150}>
                <div className="relative overflow-hidden rounded-[2.2rem] border border-[#e2d3bb] bg-gradient-to-b from-white to-[#efe3d1]">
                  <ModelViewer
                    src={showcase.model_url}
                    alt={`${showcase.name} 3D model`}
                    className="aspect-square w-full sm:aspect-[5/4] lg:aspect-square"
                    orbit="-32deg 72deg auto"
                  />
                  <div className="pointer-events-none absolute left-5 top-5 flex flex-col gap-2 text-ink">
                    <span className="w-max rounded-full bg-white/90 px-3 py-1.5 text-[0.68rem] font-bold tracking-[0.18em]">
                      CANLI 3D · {showcase.code}
                    </span>
                    <span className="w-max rounded-full bg-white/70 px-3 py-1.5 text-[0.7rem] font-medium">Sürükleyerek döndürün</span>
                  </div>
                </div>
              </Reveal>
            )}
          </div>

          <div className="mt-16 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {modes.map((m, i) => (
              <Reveal key={m.title} delay={i * 80} className="rounded-[1.5rem] border border-[#e2d3bb] bg-white/70 p-6 md:p-7">
                <span className="grid h-11 w-11 place-items-center rounded-full border border-[#d9c3a0] text-accent">
                  <m.icon width={19} height={19} />
                </span>
                <h3 className="display mt-5 text-[1.9rem]">{m.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-clay">{m.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ───────────── Detay ───────────── */}
      <section className="mx-auto max-w-[1400px] px-5 py-20 md:px-10 md:py-32">
        <Reveal>
          <p className="eyebrow">Yakından</p>
          <h2 className="display mt-4 max-w-3xl text-5xl md:text-7xl">
            Detay, uzaktan <em>görünmez.</em>
          </h2>
        </Reveal>
        <div className="mt-14 grid gap-8 md:grid-cols-2">
          {details.map((p, i) => (
            <Reveal key={p.id} delay={i * 120}>
              <Link href={`/urun/${p.slug}`} className="group block">
                <div className="relative aspect-[16/10] overflow-hidden rounded-[1.75rem] bg-sand">
                  <Image
                    src={p.detail_image_url!}
                    alt={`${p.name} detay`}
                    fill
                    sizes="(min-width: 768px) 50vw, 100vw"
                    className="object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-105"
                  />
                </div>
                <p className="mt-5 max-w-lg leading-relaxed text-cocoa/80">{p.description}</p>
                <p className="mt-3 flex items-center gap-2 text-sm font-semibold transition-colors group-hover:text-accent">
                  {p.name} <ArrowRight width={16} height={16} />
                </p>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ───────────── Marka ───────────── */}
      <section className="px-5 pb-20 md:px-10 md:pb-28">
        <Reveal className="mx-auto grid max-w-[1400px] items-center gap-10 md:grid-cols-[1.1fr_0.9fr] md:gap-16">
          <Image
            src="/brand/logo.png"
            alt="Velora Concept — Furniture & Living"
            width={900}
            height={800}
            sizes="(min-width: 768px) 50vw, 100vw"
            className="mx-auto h-auto w-full max-w-[560px]"
          />
          <div>
            <p className="eyebrow">Velora Concept</p>
            <h2 className="display mt-4 text-5xl md:text-7xl">
              Furniture <em>&amp;</em> Living
            </h2>
            <div aria-hidden className="gold-rule mt-8 w-32" />
            <p className="mt-8 max-w-md leading-relaxed text-cocoa/80">
              Her parça, yaşayacağı odayı düşünerek tasarlandı. Satın almadan önce kendi evinizde, gerçek
              ölçüsünde görün.
            </p>
            <Link href="/koleksiyon" className="btn btn-accent mt-9">
              Koleksiyonu Keşfet
              <ArrowRight />
            </Link>
          </div>
        </Reveal>
      </section>

      {/* ───────────── CTA ───────────── */}
      <section className="px-5 pb-20 md:px-10 md:pb-28">
        <Reveal className="on-dark relative mx-auto max-w-[1400px] overflow-hidden rounded-[2.2rem] bg-ink px-7 py-16 text-center text-cream ring-1 ring-[#cfa66a]/35 md:py-24">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(212,171,108,0.28),transparent_60%)]" />
          <div aria-hidden className="gold-rule mx-auto mb-10 w-40" />
          <h2 className="display relative mx-auto max-w-3xl text-5xl md:text-7xl">
            Odanız hazır. Mobilyanız <em>bir dokunuş</em> uzakta.
          </h2>
          <p className="relative mx-auto mt-5 max-w-xl text-cream/70">
            Odanızın fotoğrafını yükleyin, mobilyalarımızı yerleştirin ve beğendiğiniz seçkiyi satın alın.
          </p>
          <div className="relative mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/evinde-dene?mod=oda" className="btn btn-accent">
              Odamın Fotoğrafını Yükle
              <ArrowRight />
            </Link>
            <Link href="/teklif" className="btn btn-light">
              Sepetim
            </Link>
          </div>
        </Reveal>
      </section>
    </>
  );
}
