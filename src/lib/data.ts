import { cacheLife, cacheTag } from "next/cache";
import { seedProducts, type Product } from "./products";
import { supabase } from "./supabase";

const dims: Record<string, [number, number]> = Object.fromEntries(
  seedProducts.map((p) => [p.image_url, [p.image_width, p.image_height]]),
);

export async function getProducts(): Promise<Product[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("products");

  if (!supabase) return seedProducts;
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  if (error || !data || data.length === 0) return seedProducts;

  return data.map((r) => ({
    id: r.id,
    slug: r.slug,
    code: r.code,
    name: r.name,
    category: r.category,
    tagline: r.tagline ?? "",
    description: r.description,
    width_cm: r.width_cm,
    height_cm: r.height_cm,
    depth_cm: r.depth_cm,
    materials: r.materials ?? [],
    image_url: r.image_url,
    image_width: r.image_width ?? dims[r.image_url]?.[0] ?? 1000,
    image_height: r.image_height ?? dims[r.image_url]?.[1] ?? 1000,
    detail_image_url: r.detail_image_url,
    model_url: r.model_url,
    sort_order: r.sort_order,
  }));
}

export async function getProduct(slug: string) {
  const all = await getProducts();
  return all.find((p) => p.slug === slug) ?? null;
}
