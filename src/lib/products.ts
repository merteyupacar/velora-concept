export type Product = {
  id: string;
  slug: string;
  code: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
  width_cm: number;
  height_cm: number;
  depth_cm: number;
  materials: string[];
  image_url: string;
  image_width: number;
  image_height: number;
  detail_image_url: string | null;
  model_url: string | null;
  sort_order: number;
};

/**
 * Katalogdaki ürünler. Supabase bağlıyken `products` tablosu esas alınır;
 * bağlantı yoksa (veya tablo boşsa) site bu listeyle çalışır.
 */
export const seedProducts: Product[] = [
  {
    id: "vc-29",
    slug: "mokka-kahve-kosesi",
    code: "VC-29",
    name: "Mokka Kahve Köşesi",
    category: "Kahve Köşesi",
    tagline: "Sıcak ışıkla aydınlanan vitrin ve açık tezgâh",
    description:
      "Cam kapaklı üst raflar fincanları sergiler. Sıcak ışık açık tezgâhı aydınlatırken, geniş çekmece ve alt dolaplar kahve ekipmanlarına yer açar.",
    width_cm: 130,
    height_cm: 220,
    depth_cm: 40,
    materials: ["MDFLam gövde"],
    image_url: "/images/products/mokka-main.jpg",
    image_width: 706,
    image_height: 1024,
    detail_image_url: "/images/products/mokka-detail.jpg",
    model_url: "/models/mokka-kahve-kosesi.glb",
    sort_order: 1,
  },
  {
    id: "vc-36",
    slug: "arden-ahsap-konsol",
    code: "VC-36",
    name: "Arden Ahşap Konsol",
    category: "Konsol",
    tagline: "Yatay damarlı, kulpsuz alçak gövde",
    description:
      "Kulpsuz ön paneller, ahşabın yatay damarlarını öne çıkarır. Kısa ayaklar alçak gövdeyi tamamlar.",
    width_cm: 160,
    height_cm: 40,
    depth_cm: 35,
    materials: ["Ahşap gövde"],
    image_url: "/images/products/arden-main.jpg",
    image_width: 963,
    image_height: 819,
    detail_image_url: "/images/products/arden-detail.jpg",
    model_url: "/models/arden-ahsap-konsol.glb",
    sort_order: 2,
  },
  {
    id: "vc-9",
    slug: "luna-puf",
    code: "VC-9",
    name: "Luna Puf",
    category: "Puf",
    tagline: "Lake gövdenin kıvrımında kazayağı minder",
    description:
      "Siyah lake boyalı ahşap gövde, oturma minderini iki yandan sarar. Kahverengi ve krem tonlarındaki kazayağı deseni, gövdenin kıvrımını öne çıkarır.",
    width_cm: 60,
    height_cm: 42,
    depth_cm: 45,
    materials: ["Lake boyalı ahşap gövde", "Kazayağı desenli dokuma kumaş"],
    image_url: "/images/products/luna-main.jpg",
    image_width: 928,
    image_height: 966,
    detail_image_url: "/images/products/luna-detail.jpg",
    model_url: "/models/luna-puf.glb",
    sort_order: 3,
  },
  {
    id: "vc-14",
    slug: "lavin-gardirop",
    code: "VC-14",
    name: "Lavin Gardırop",
    category: "Gardırop",
    tagline: "İnce çerçeveler, dikey kanallar, uzun ahşap kulplar",
    description:
      "İnce çerçeveler, membran kapakların düz yüzeyini çevreler. Ahşap tonlu uzun kulplar, alt panellerdeki dikey kanallarla aynı doğrultuda uzanır.",
    width_cm: 180,
    height_cm: 280,
    depth_cm: 55,
    materials: ["MDFLam gövde", "Membran kapak"],
    image_url: "/images/products/lavin-main.jpg",
    image_width: 845,
    image_height: 989,
    detail_image_url: "/images/products/lavin-detail.jpg",
    model_url: "/models/lavin-gardirop.glb",
    sort_order: 4,
  },
];

export function formatDims(p: Pick<Product, "width_cm" | "height_cm" | "depth_cm">) {
  return `${p.width_cm} × ${p.height_cm} × ${p.depth_cm} cm`;
}
