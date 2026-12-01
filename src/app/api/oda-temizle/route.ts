import { generateText } from "ai";
import { aiErrorResponse, clientIp, parseImage, rateLimit } from "@/lib/server/limits";

export const maxDuration = 120;

/**
 * Müşterinin oda fotoğrafını yapay zekâyla boşaltır:
 * - "resim": duvardaki tablo, çerçeve, poster ve asılı süsler kaldırılır.
 * - "esya": taşınabilir tüm mobilya ve dekor kaldırılır; boş oda kalır.
 * Fotoğraf saklanmaz; sonuç yalnızca müşterinin tarayıcısına döner.
 */
const GOREVLER = {
  resim:
    "Remove ONLY the things hanging on the walls: framed pictures, paintings, posters, photo frames, wall signs, wall clocks, " +
    "wall shelves with their contents and other wall-hung decorations. Fill the freed wall area with the same wall colour, paint texture and lighting, " +
    "so it looks like nothing was ever hung there. Keep everything else in the room exactly as it is (furniture, rugs, curtains, lamps, ceiling, floor).",
  esya:
    "Remove ALL movable furniture and decor so the room becomes empty: sofas, armchairs, tables, chairs, beds, cabinets, shelves, rugs, " +
    "cushions, plants, wall pictures and frames, wall shelves, lamps standing on the floor or furniture, and any clutter. " +
    "Keep the architecture: walls and their colour, floor and its material, ceiling and ceiling lights, windows, doors, curtains and curtain rods, " +
    "radiators, sockets and switches. Reconstruct the floor and walls that were hidden behind the removed items realistically, " +
    "with matching texture, perspective and lighting.",
} as const;

export async function POST(req: Request) {
  if (!rateLimit(`temizle:${clientIp(req)}`, 8, 60 * 60 * 1000)) {
    return Response.json({ error: "Saatlik sınıra ulaşıldı. Lütfen biraz sonra tekrar deneyin." }, { status: 429 });
  }
  const body = (await req.json().catch(() => null)) as { image?: unknown; tur?: unknown } | null;
  const img = parseImage(body?.image);
  if (!img) return Response.json({ error: "Geçersiz görsel." }, { status: 400 });
  const tur = body?.tur === "esya" ? "esya" : "resim";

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
                "Edit this real photo of a customer's room. " +
                GOREVLER[tur] +
                " Strict rules: keep the exact same camera position, angle, lens, framing and image proportions; do not crop, zoom, widen or extend the scene; " +
                "do not change the wall colours, floor, windows or lighting; do not add any new objects, people, text or watermarks. " +
                "The result must look like an unedited photograph of the same room.",
            },
            { type: "file", mediaType: img.mediaType, data: img.base64 },
          ],
        },
      ],
    });
    const file = result.files.find((f) => f.mediaType.startsWith("image/"));
    if (!file) return Response.json({ error: "Fotoğraf düzenlenemedi, lütfen tekrar deneyin." }, { status: 502 });
    const b64 = file.base64.startsWith("data:") ? file.base64 : `data:${file.mediaType};base64,${file.base64}`;
    return Response.json({ image: b64 });
  } catch (e) {
    console.error("oda-temizle", e);
    return aiErrorResponse(e, "Fotoğraf şu anda düzenlenemedi.");
  }
}
