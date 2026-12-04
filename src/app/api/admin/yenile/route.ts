import { revalidateTag } from "next/cache";
import { yetkisiz, yoneticiMi } from "@/lib/server/admin";

/** Yönetici bir ürünü kaydettiğinde sitedeki katalog önbelleği hemen yenilenir. */
export async function POST(req: Request) {
  if (!(await yoneticiMi(req))) return yetkisiz();
  revalidateTag("products", { expire: 0 });
  return Response.json({ ok: true });
}
