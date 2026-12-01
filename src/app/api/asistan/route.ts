import Anthropic from "@anthropic-ai/sdk";
import { getProducts } from "@/lib/data";
import { asistanSistemi } from "@/lib/server/asistan";
import { clientIp, rateLimit } from "@/lib/server/limits";

export const maxDuration = 60;

type Mesaj = { role: "user" | "assistant"; content: string };

function mesajlariAyikla(govde: unknown): Mesaj[] | null {
  const liste = (govde as { mesajlar?: unknown })?.mesajlar;
  if (!Array.isArray(liste) || liste.length === 0 || liste.length > 40) return null;
  const temiz: Mesaj[] = [];
  for (const m of liste) {
    const role = (m as Mesaj)?.role;
    const content = (m as Mesaj)?.content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    const metin = content.trim().slice(0, 2000);
    if (metin) temiz.push({ role, content: metin });
  }
  // Konuşma kullanıcıyla başlar ve kullanıcıyla biter.
  while (temiz[0]?.role === "assistant") temiz.shift();
  if (temiz.length === 0 || temiz[temiz.length - 1].role !== "user") return null;
  return temiz.slice(-20);
}

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "Asistan şu anda hazırlanıyor.", code: "ai_unavailable" }, { status: 503 });
  }
  const ip = clientIp(req);
  if (!rateLimit(`asistan:${ip}`, 20, 10 * 60_000)) {
    return Response.json({ error: "Çok sık mesaj gönderildi, lütfen birkaç dakika sonra tekrar deneyin." }, { status: 429 });
  }

  const mesajlar = mesajlariAyikla(await req.json().catch(() => null));
  if (!mesajlar) return Response.json({ error: "Geçersiz mesaj." }, { status: 400 });

  const urunler = await getProducts();
  const client = new Anthropic();

  const stream = client.beta.messages.stream({
    model: "claude-opus-5-5",
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    cache_control: { type: "ephemeral" },
    system: asistanSistemi(urunler),
    messages: mesajlar,
  });

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        const son = await stream.finalMessage();
        if (son.stop_reason === "refusal") {
          controller.enqueue(encoder.encode("\n\nBu konuda yardımcı olamıyorum. Velora ürünleri, ölçüler ya da siparişinizle ilgili her soruda buradayım."));
        } else if (son.stop_reason === "max_tokens") {
          controller.enqueue(encoder.encode("…"));
        }
      } catch (e) {
        console.error("asistan", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
        const mesaj =
          e instanceof Anthropic.RateLimitError
            ? "Şu an çok yoğunuz, lütfen biraz sonra tekrar deneyin."
            : "Bağlantıda bir sorun oluştu. Lütfen tekrar deneyin ya da /satis-sonrasi sayfasından bize yazın.";
        controller.enqueue(encoder.encode(`\n\n${mesaj}`));
      } finally {
        controller.close();
      }
    },
    cancel() {
      stream.abort();
    },
  });

  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
