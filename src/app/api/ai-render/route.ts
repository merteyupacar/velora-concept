import { generateText } from "ai";
import { getProducts } from "@/lib/data";
import { aiErrorResponse, clientIp, parseImage, rateLimit } from "@/lib/server/limits";

export const maxDuration = 120;

type Body = { image?: unknown; slugs?: unknown; kind?: unknown };

export async function POST(req: Request) {
  if (!rateLimit(`render:${clientIp(req)}`, 30, 60 * 60 * 1000)) {
    return Response.json({ error: "Saatlik fotoğraf sınırına ulaşıldı. Lütfen biraz sonra tekrar deneyin." }, { status: 429 });
  }
  const body = (await req.json().catch(() => null)) as Body | null;
  const img = parseImage(body?.image);
  if (!img) return Response.json({ error: "Geçersiz görsel." }, { status: 400 });
  const kind = body?.kind === "photo" ? "photo" : "room";
  const slugs = Array.isArray(body?.slugs) ? body.slugs.filter((s): s is string => typeof s === "string").slice(0, 6) : [];

  // ürünlerin gerçek fotoğrafları: modelin mobilyayı aslına uygun çizmesi için referans
  const all = await getProducts();
  const products = [...new Set(slugs)].map((s) => all.find((p) => p.slug === s)).filter((p) => p !== undefined);
  const origin = new URL(req.url).origin;
  const refs = (
    await Promise.all(
      products.slice(0, 6).map(async (p) => {
        try {
          const r = await fetch(new URL(p.image_url, origin));
          if (!r.ok) return null;
          return { name: p.name, data: new Uint8Array(await r.arrayBuffer()) };
        } catch {
          return null;
        }
      }),
    )
  ).filter((r) => r !== null);

  const list = products.map((p) => `- ${p.name} (${p.width_cm}×${p.height_cm}×${p.depth_cm} cm): ${p.description}`).join("\n");
  const task =
    kind === "photo"
      ? "The FIRST image is a customer's real room photo with rough 3D placeholder models of our furniture composited into it. " +
        "Replace each placeholder with a truly photographic version of the SAME product, using the reference photos for its exact design, " +
        "proportions, colours and materials: real wood grain, fabric weave, metal and glass reflections, fine edges and details. " +
        "The furniture must look like it was really photographed in this room with the same camera: match the room's lighting direction, " +
        "colour temperature, exposure, perspective, lens distortion, noise and focus; add correct contact shadows, soft shadows and floor reflections. " +
        "Do NOT change the room itself (walls, windows, floor, existing objects, camera angle, framing, image proportions); do not crop or extend the scene. " +
        "Floor-standing furniture must stand firmly on the floor: if a placeholder seems to float or its shadow is detached, ground the piece where it stands " +
        "(extend it down to the floor line at the same horizontal position) and replace the fake shadow with a natural contact shadow. " +
        "Wall-mounted pieces (mirrors, paintings, shelves) must sit flat on the wall behind them. " +
        "Remove any caption, size label or watermark text from the image. "
      : "The FIRST image is a 3D render of a room designed with our furniture. " +
        "Turn it into a high-end interior photograph (architectural/editorial photo, natural daylight from the window, realistic materials, " +
        "soft global illumination, subtle depth of field). Keep the exact same camera angle, framing, room size, wall colour, floor and window.";

  try {
    // Model ara sıra görsel yerine yalnızca metin döndürür; bir kez daha denenir.
    const uret = () =>
      generateText({
      model: "google/gemini-3.1-flash-image",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text:
                `${task}\n\n` +
                "Strict rules: keep every piece of furniture at exactly the same position, size, rotation and count. " +
                "Do not add, remove or move furniture and do not add people, text, logos or watermarks. " +
                "The reference photos may show styling props around the product (lamps, vases, books, plants, rugs, other furniture): " +
                "these are NOT part of the product, never copy them into the room. " +
                "The furniture must keep its exact design, proportions, colours and materials; the following reference photos show the real products:\n" +
                list,
            },
            { type: "file", mediaType: img.mediaType, data: img.base64 },
            ...refs.flatMap((r) => [
              { type: "text" as const, text: `Reference photo of the real product: ${r.name}` },
              { type: "file" as const, mediaType: "image/jpeg", data: r.data },
            ]),
          ],
        },
      ],
    });
    let result = await uret();
    if (!result.files.some((f) => f.mediaType.startsWith("image/"))) {
      console.warn("ai-render: görsel dönmedi, yeniden deneniyor:", result.text.slice(0, 300));
      result = await uret();
    }
    const file = result.files.find((f) => f.mediaType.startsWith("image/"));
    if (!file) return Response.json({ error: "Görsel üretilemedi, lütfen tekrar deneyin." }, { status: 502 });
    const b64 = file.base64.startsWith("data:") ? file.base64 : `data:${file.mediaType};base64,${file.base64}`;
    return Response.json({ image: b64 });
  } catch (e) {
    console.error("ai-render", e);
    return aiErrorResponse(e, "Fotoğraf şu anda üretilemedi.");
  }
}
