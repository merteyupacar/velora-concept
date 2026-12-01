import { generateText, Output } from "ai";
import { z } from "zod";
import { clientIp, parseImage, rateLimit } from "@/lib/server/limits";

export const maxDuration = 60;

const schema = z.object({
  is_room: z.boolean().describe("Fotoğraf gerçekten bir iç mekân/oda mı"),
  room_type: z.string().describe("Odanın türü, Türkçe (ör. Oturma odası, Yatak odası)"),
  width_m: z.number().describe("Fotoğrafta karşıdaki duvarın tahmini genişliği (metre)"),
  depth_m: z.number().describe("Kameradan karşı duvara tahmini oda derinliği (metre)"),
  height_m: z.number().describe("Tahmini tavan yüksekliği (metre)"),
  wall_color_hex: z.string().describe("Baskın duvar rengi, #rrggbb"),
  floor: z.enum(["mese", "ceviz", "mermer", "beton"]).describe("Zemine en yakın tür: mese=açık ahşap, ceviz=koyu ahşap/parke, mermer=taş/seramik/mermer, beton=gri beton/halı"),
  camera_height_m: z.number().describe("Fotoğrafın çekildiği yükseklik (metre)"),
  camera_pitch_deg: z.number().describe("Kameranın yatayla açısı; aşağı bakıyorsa negatif (derece)"),
  camera_fov_deg: z.number().describe("Dikey görüş açısı (derece), telefon fotoğrafında genelde 45-70"),
  summary: z.string().describe("Odanın kısa Türkçe tarifi, en fazla 2 cümle"),
});

export async function POST(req: Request) {
  if (!rateLimit(`analiz:${clientIp(req)}`, 20, 60 * 60 * 1000)) {
    return Response.json({ error: "Çok fazla istek. Lütfen biraz sonra tekrar deneyin." }, { status: 429 });
  }
  const body = (await req.json().catch(() => null)) as { image?: unknown } | null;
  const img = parseImage(body?.image);
  if (!img) return Response.json({ error: "Geçersiz görsel." }, { status: 400 });

  try {
    const { output } = await generateText({
      model: "google/gemini-3-flash",
      output: Output.object({ schema }),
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text:
                "Bu bir mobilya mağazasının 'odanı tasarla' aracı için yüklenmiş oda fotoğrafı. " +
                "Odayı dikkatle incele ve ölçüleri gerçekçi biçimde tahmin et (kapı ~2,0 m, priz ~0,3 m, tavan genelde 2,5-2,9 m gibi referanslar kullan). " +
                "Kamera yüksekliğini, eğimini ve dikey görüş açısını, fotoğraftaki perspektiften tahmin et.",
            },
            { type: "file", mediaType: img.mediaType, data: img.base64 },
          ],
        },
      ],
    });
    const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
    return Response.json({
      ...output,
      width_m: clamp(output.width_m, 2, 9),
      depth_m: clamp(output.depth_m, 2, 9),
      height_m: clamp(output.height_m, 2.2, 3.6),
      camera_height_m: clamp(output.camera_height_m, 0.5, 2.4),
      camera_pitch_deg: clamp(output.camera_pitch_deg, -45, 15),
      camera_fov_deg: clamp(output.camera_fov_deg, 25, 95),
      wall_color_hex: /^#[0-9a-f]{6}$/i.test(output.wall_color_hex) ? output.wall_color_hex : "#efe8dc",
    });
  } catch (e) {
    console.error("oda-analiz", e);
    return Response.json({ error: "Oda şu anda analiz edilemedi." }, { status: 502 });
  }
}
