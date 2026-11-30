import type { Metadata } from "next";
import { Suspense } from "react";
import { getProducts } from "@/lib/data";
import { Studio } from "@/components/studio/Studio";

export const metadata: Metadata = {
  title: "Evinde Dene — Oda Stüdyosu",
  description:
    "Odanızı ölçülerle kurun, 3D taramanızı ya da fotoğrafınızı yükleyin; Velora Concept mobilyalarını gerçek ölçüsünde yerleştirin.",
};

export default async function StudioPage() {
  const products = await getProducts();
  return (
    <Suspense fallback={<div className="h-[calc(100dvh-4.5rem)]" />}>
      <Studio products={products} />
    </Suspense>
  );
}
