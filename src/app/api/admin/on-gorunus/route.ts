import { generateText } from "ai";
import { aiErrorResponse, parseImage } from "@/lib/server/limits";
import { yetkisiz, yoneticiMi } from "@/lib/server/admin";

export const maxDuration = 120;

/**
 * 3D model üretiminin ilk adımı: ürün fotoğrafından düz, perspektifsiz ön görünüş.
 * Ürün saf macenta (#FF00FF) zemin üzerine çizilir; tarayıcı bu zemini ayıklayıp
 * ürünün siluetini gerçek ölçülerinde 3D gövdeye dönüştürür.
 */
export async function POST(req: Request) {
  if (!(await yoneticiMi(req))) return yetkisiz();
  const body = (await req.json().catch(() => null)) as
    | { image?: unknown; name?: unknown; category?: unknown; width_cm?: unknown; height_cm?: unknown; mount?: unknown }
    | null;
  const img = parseImage(body?.image, 6_000_000);
  if (!img) return Response.json({ error: "Geçersiz görsel." }, { status: 400 });
  const ad = typeof body?.name === "string" ? body.name.slice(0, 80) : "furniture";
  const kategori = typeof body?.category === "string" ? body.category.slice(0, 40) : "";
  const w = Number(body?.width_cm) || 0;
  const h = Number(body?.height_cm) || 0;

  const istem =
    `This is a product photo of "${ad}"${kategori ? ` (${kategori})` : ""}, outer size ${w} cm wide × ${h} cm high. ` +
    "Create a straight-on FRONT ELEVATION of this exact product: orthographic view from directly in front, centred, no perspective, " +
    "no rotation, camera at half the product's height, the whole product visible and filling the frame edge to edge. " +
    `Keep the exact design, proportions (width:height = ${w}:${h}), colours, materials, wood grain, handles and details of the product in the photo. ` +
    "Remove everything that is not part of the product (walls, floor, rugs, plants, vases, lamps, books, decorations, people). " +
    "If the product has glass doors or open shelves, show them empty and clean. " +
    "Place the product on a perfectly flat, uniform pure magenta background (#FF00FF) with no shadow, no floor, no gradient, no reflections and no text.";

  try {
    const uret = () =>
      generateText({
        model: "google/gemini-3.1-flash-image",
        messages: [{ role: "user", content: [{ type: "text", text: istem }, { type: "file", mediaType: img.mediaType, data: img.base64 }] }],
      });
    let result = await uret();
    if (!result.files.some((f) => f.mediaType.startsWith("image/"))) result = await uret();
    const file = result.files.find((f) => f.mediaType.startsWith("image/"));
    if (!file) return Response.json({ error: "Ön görünüş üretilemedi, lütfen tekrar deneyin." }, { status: 502 });
    const b64 = file.base64.startsWith("data:") ? file.base64 : `data:${file.mediaType};base64,${file.base64}`;
    return Response.json({ image: b64 });
  } catch (e) {
    console.error("on-gorunus", e);
    return aiErrorResponse(e, "Ön görünüş şu anda üretilemedi.");
  }
}
