import type { Metadata } from "next";
import { Suspense } from "react";
import { getProducts } from "@/lib/data";
import { CollectionGrid } from "@/components/CollectionGrid";

export const metadata: Metadata = {
  title: "Koleksiyon",
  description: "Velora Concept koleksiyonu: gardıroplar, konsollar, kahve köşeleri, aynalar ve daha fazlası.",
};

export default async function CollectionPage() {
  const products = await getProducts();
  return (
    <div className="mx-auto max-w-[1400px] px-5 pb-24 pt-12 md:px-10 md:pb-32 md:pt-20">
      <p className="eyebrow rise">Koleksiyon · {products.length} parça</p>
      <h1 className="display rise mt-4 max-w-4xl text-6xl md:text-8xl" style={{ ["--rise-delay" as string]: "80ms" }}>
        Sakin çizgiler, <em>sıcak</em> yüzeyler.
      </h1>
      <p className="rise mt-6 max-w-xl leading-relaxed text-cocoa/80" style={{ ["--rise-delay" as string]: "160ms" }}>
        Her parçanın kendi sayfası var; ölçüleriyle inceleyin, kendi odanızda deneyin.
      </p>
      <Suspense fallback={null}>
        <CollectionGrid products={products} />
      </Suspense>
    </div>
  );
}
