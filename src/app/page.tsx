import Image from "next/image";
import Link from "next/link";
import { getProducts } from "@/lib/data";
import { formatDims } from "@/lib/products";
import { ProductCard } from "@/components/ProductCard";
import { Reveal } from "@/components/Reveal";
import { ModelViewer } from "@/components/ModelViewer";
import { ArrowRight, Camera, Phone, Ruler, Scan } from "@/components/icons";

const modes = [
  {
    icon: Phone,
    title: "Canlı AR",
    text: "Telefonunuzun kamerasını odanıza tutun; mobilya gerçek ölçüsüyle zemine yerleşsin. Etrafında dolaşın, yakından bakın.",
  },
  {
    icon: Scan,
    title: "3D oda taraması",
    text: "Odanızı telefonunuzla 3D tarayın, dosyayı yükleyin. Evinizin dijital ikizinde mobilyaları dilediğiniz gibi yerleştirin.",
  },
  {
    icon: Camera,
    title: "Tek fotoğrafla",
    text: "Odanızın bir fotoğrafını yükleyin; mobilyayı fotoğrafın içine perspektifiyle oturtun ve sonucu kaydedin.",
  },
  {
    icon: Ruler,
    title: "Ölçülerle oda",
    text: "Sadece en, boy ve yüksekliği girin. Duvar rengini ve zemini seçin; mobilyanın sığıp sığmadığını santimiyle görün.",
  },
];

const steps = [
  ["01", "Odanızı getirin", "AR ile canlı bakın, 3D taramanızı ya da fotoğrafınızı yükleyin, isterseniz yalnızca ölçüleri girin."],
  ["02", "Mobilyayı yerleştirin", "Parçaları sürükleyin, döndürün, duvara yaslayın. Her şey katalogdaki gerçek ölçüsünde."],
  ["03", "Kaydedin, teklif alın", "Tasarımınızı bağlantıyla paylaşın, görselini indirin ve aynı seçki için teklif isteyin."],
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
              Evinde Dene · 3D &amp; AR
            </p>
            <h1 className="display rise mt-7 text-[3.3rem] sm:text-7xl lg:text-[5.6rem]" style={{ ["--rise-delay" as string]: "80ms" }}>
              Önce evinizde <em>görün.</em>
              <br />
              Sonra karar verin.
            </h1>
            <p className="rise mt-7 max-w-xl text-[1.05rem] leading-relaxed text-cocoa/80" style={{ ["--rise-delay" as string]: "180ms" }}>
              Velora Concept mobilyalarını kendi odanıza gerçek ölçüleriyle yerleştirin —
              telefonunuzun kamerasıyla, odanızın 3D taramasıyla ya da tek bir fotoğrafla.
            </p>
            <div className="rise mt-9 flex flex-col gap-3 sm:flex-row" style={{ ["--rise-delay" as string]: "280ms" }}>
              <Link href="/evinde-dene" className="btn btn-accent">
                Evinde Dene
                <ArrowRight />
              </Link>
              <Link href="/koleksiyon" className="btn btn-ghost">
                Koleksiyonu Keşfet
              </Link>
            </div>
            <dl className="rise mt-12 grid max-w-md grid-cols-3 gap-6 border-t border-ink/15 pt-6" style={{ ["--rise-delay" as string]: "380ms" }}>
              {[
                ["1:1", "Gerçek ölçü"],
                ["4", "Deneme yöntemi"],
                ["0", "Uygulama indirme"],
              ].map(([k, v]) => (
                <div key={v}>
                  <dt className="display text-4xl">{k}</dt>
                  <dd className="mt-1 text-xs font-medium text-clay">{v}</dd>
                </div>
              ))}
            </dl>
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
            ["Gerçek ölçüde yerleştirin", "Artırılmış gerçeklik", "3D oda taraması", "Fotoğrafla deneme", "Tasarımı kaydedin", "Teklifinizi alın"].map(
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

      {/* ───────────── Evinde Dene ───────────── */}
      <section id="nasil-calisir" className="on-dark scroll-mt-20 bg-ink text-cream">
        <div className="mx-auto max-w-[1400px] px-5 py-20 md:px-10 md:py-32">
          <div className="grid gap-14 lg:grid-cols-2 lg:items-center">
            <Reveal>
              <p className="eyebrow !text-accent">Evinde Dene</p>
              <h2 className="display mt-4 text-5xl md:text-7xl">
                Eviniz, <em>sizin</em> showroom&apos;unuz.
              </h2>
              <p className="mt-6 max-w-xl leading-relaxed text-cream/65">
                Bir mobilyanın eve yakışıp yakışmayacağını hayal etmek zorunda değilsiniz. Odanızı
                getirin, mobilyayı gerçek ölçüsünde içine koyun; karar vermeden önce her açıdan bakın.
              </p>
              <ol className="mt-10 space-y-7">
                {steps.map(([n, t, d]) => (
                  <li key={n} className="flex gap-6 border-t border-cream/15 pt-6">
                    <span className="display text-3xl text-accent">{n}</span>
                    <div>
                      <p className="text-lg font-semibold">{t}</p>
                      <p className="mt-1.5 text-sm leading-relaxed text-cream/55">{d}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <Link href="/evinde-dene" className="btn btn-accent mt-10">
                Stüdyoyu Aç
                <ArrowRight />
              </Link>
            </Reveal>

            {showcase?.model_url && (
              <Reveal delay={150}>
                <div className="relative overflow-hidden rounded-[2.2rem] bg-gradient-to-b from-[#efe5d5] to-[#d9c9b2]">
                  <ModelViewer
                    src={showcase.model_url}
                    alt={`${showcase.name} 3D model`}
                    className="aspect-square w-full sm:aspect-[5/4] lg:aspect-square"
                    orbit="-32deg 72deg auto"
                  />
                  <div className="pointer-events-none absolute left-5 top-5 flex flex-col gap-2 text-ink">
                    <span className="w-max rounded-full bg-cream/90 px-3 py-1.5 text-[0.68rem] font-bold tracking-[0.18em]">
                      CANLI 3D · {showcase.code}
                    </span>
                    <span className="w-max rounded-full bg-cream/70 px-3 py-1.5 text-[0.7rem] font-medium">
                      Sürükleyerek döndürün
                    </span>
                  </div>
                </div>
              </Reveal>
            )}
          </div>

          <div className="mt-20 grid gap-px overflow-hidden rounded-[1.75rem] bg-cream/12 sm:grid-cols-2 lg:grid-cols-4">
            {modes.map((m, i) => (
              <Reveal key={m.title} delay={i * 80} className="bg-ink p-7 md:p-8">
                <span className="grid h-12 w-12 place-items-center rounded-full border border-cream/25 text-accent">
                  <m.icon width={20} height={20} />
                </span>
                <h3 className="display mt-6 text-3xl">{m.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-cream/55">{m.text}</p>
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
            <Link href="/evinde-dene" className="btn btn-accent">
              Evinde Dene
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
