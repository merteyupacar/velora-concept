import { cacheLife, cacheTag } from "next/cache";
import { seedProducts, type Product } from "./products";
import { supabase } from "./supabase";

type Row = Partial<Product> & { slug: string; is_active?: boolean };

/**
 * Katalog: kod içindeki ürün listesi esastır; Supabase'teki satırlar aynı
 * slug'lı ürünün alanlarını günceller ve listeye yeni ürün ekleyebilir.
 * Supabase'te pasif (is_active = false) yapılan ürün sitede gösterilmez.
 */
export async function getProducts(): Promise<Product[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("products");

  if (!supabase) return seedProducts;
  const { data, error } = await supabase.from("products").select("*");
  if (error || !data) return seedProducts;

  const rows = data as Row[];
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const pick = (r: Row | undefined) =>
    r ? Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null && v !== undefined)) : {};

  const merged: Product[] = [];
  for (const p of seedProducts) {
    const r = bySlug.get(p.slug);
    if (r?.is_active === false) continue;
    const { id: _id, ...rest } = pick(r) as Row;
    void _id;
    merged.push({ ...p, ...rest, id: p.id });
  }
  const known = new Set(seedProducts.map((p) => p.slug));
  for (const r of rows) {
    if (known.has(r.slug) || r.is_active === false) continue;
    if (!r.name || !r.image_url || !r.width_cm || !r.height_cm || !r.depth_cm) continue;
    merged.push({
      id: String(r.id ?? r.slug),
      slug: r.slug,
      code: r.code ?? "",
      name: r.name,
      category: r.category ?? "Mobilya",
      tagline: r.tagline ?? "",
      description: r.description ?? "",
      width_cm: r.width_cm,
      height_cm: r.height_cm,
      depth_cm: r.depth_cm,
      dims_note: r.dims_note ?? null,
      unknown_dims: r.unknown_dims ?? [],
      materials: r.materials ?? [],
      image_url: r.image_url,
      image_width: r.image_width ?? 1000,
      image_height: r.image_height ?? 1000,
      detail_image_url: r.detail_image_url ?? null,
      model_url: r.model_url ?? null,
      mount: r.mount === "wall" ? "wall" : "floor",
      sort_order: r.sort_order ?? 999,
    });
  }
  return merged.sort((a, b) => a.sort_order - b.sort_order);
}

export async function getProduct(slug: string) {
  const all = await getProducts();
  return all.find((p) => p.slug === slug) ?? null;
}
