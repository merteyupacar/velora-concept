import type { Metadata } from "next";
import { getProducts } from "@/lib/data";
import { ProductCard } from "@/components/ProductCard";
import { Reveal } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "Koleksiyon",
  description: "Velora Concept koleksiyonu: her ürünü 3D inceleyin ve kendi odanızda deneyin.",
};

export default async function CollectionPage() {
  const products = await getProducts();
  return (
    <div className="mx-auto max-w-[1400px] px-5 pb-24 pt-12 md:px-10 md:pb-32 md:pt-20">
      <p className="eyebrow rise">Koleksiyon · {products.length} parça</p>
      <h1 className="display rise mt-4 max-w-4xl text-6xl md:text-8xl" style={{ ["--rise-delay" as string]: "80ms" }}>
        Sakin çizgiler, <em className="text-accent">sıcak</em> yüzeyler.
      </h1>
      <p className="rise mt-6 max-w-xl leading-relaxed text-cocoa/80" style={{ ["--rise-delay" as string]: "160ms" }}>
        Her parçayı 3D olarak inceleyebilir, ölçüleriyle birlikte kendi odanıza yerleştirebilirsiniz.
      </p>

      <div className="mt-16 grid gap-x-8 gap-y-16 sm:grid-cols-2 lg:grid-cols-2">
        {products.map((p, i) => (
          <Reveal key={p.id} delay={(i % 2) * 120} className={i % 2 === 1 ? "sm:mt-24" : ""}>
            <ProductCard product={p} priority={i < 2} />
          </Reveal>
        ))}
      </div>
    </div>
  );
}
