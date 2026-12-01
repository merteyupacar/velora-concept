import { generateText } from "ai";
import { getProducts } from "@/lib/data";
import { clientIp, parseImage, rateLimit } from "@/lib/server/limits";

export const maxDuration = 120;

type Body = { image?: unknown; slugs?: unknown; kind?: unknown };

export async function POST(req: Request) {
  if (!rateLimit(`render:${clientIp(req)}`, 8, 60 * 60 * 1000)) {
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
      products.slice(0, 4).map(async (p) => {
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
      ? "The FIRST image is a customer's real room photo with 3D-rendered furniture composited into it. " +
        "Make the inserted furniture look like it was really photographed in this room: match the room's lighting, colour temperature, " +
        "perspective, grain and focus; add correct contact shadows, soft shadows and reflections on the floor and walls. " +
        "Do NOT change the room itself (walls, windows, existing objects, camera angle, framing)."
      : "The FIRST image is a 3D render of a room designed with our furniture. " +
        "Turn it into a high-end interior photograph (architectural/editorial photo, natural daylight from the window, realistic materials, " +
        "soft global illumination, subtle depth of field). Keep the exact same camera angle, framing, room size, wall colour, floor and window.";

  try {
    const result = await generateText({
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
    const file = result.files.find((f) => f.mediaType.startsWith("image/"));
    if (!file) return Response.json({ error: "Görsel üretilemedi, lütfen tekrar deneyin." }, { status: 502 });
    const b64 = file.base64.startsWith("data:") ? file.base64 : `data:${file.mediaType};base64,${file.base64}`;
    return Response.json({ image: b64 });
  } catch (e) {
    console.error("ai-render", e);
    return Response.json({ error: "Fotoğraf şu anda üretilemedi." }, { status: 502 });
  }
}
