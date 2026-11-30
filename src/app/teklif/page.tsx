import type { Metadata } from "next";
import { getProducts } from "@/lib/data";
import { InquiryClient } from "@/components/InquiryClient";

export const metadata: Metadata = {
  title: "Teklif İste",
  description: "Seçtiğiniz Velora Concept parçaları için teklif isteyin.",
};

export default async function InquiryPage() {
  const products = await getProducts();
  return <InquiryClient products={products} />;
}
