/**
 * Basit istek sınırlayıcı (sunucu örneği başına, bellek içi).
 * Yapay zekâ çağrıları ücretli olduğu için kötüye kullanıma karşı ilk savunma hattıdır;
 * asıl harcama sınırı Vercel AI Gateway bütçesiyle konmalıdır.
 */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const list = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    buckets.set(key, list);
    return false;
  }
  list.push(now);
  buckets.set(key, list);
  if (buckets.size > 5000) buckets.clear();
  return true;
}

export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "anon";
}

const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;

/** Tarayıcıdan gelen görseli (data URL) doğrular ve ayrıştırır. */
export function parseImage(dataUrl: unknown, maxBytes = 3_500_000) {
  if (typeof dataUrl !== "string") return null;
  const m = DATA_URL.exec(dataUrl);
  if (!m) return null;
  const bytes = Math.floor((m[2].length * 3) / 4);
  if (bytes > maxBytes) return null;
  return { mediaType: m[1], base64: m[2] };
}

/** Yapay zekâ hatasını müşteriye gösterilecek açıklamaya çevirir. */
export function aiErrorResponse(e: unknown, fallback: string) {
  const text = String((e as { message?: string })?.message ?? e);
  if (/free tier|credits|no_providers_available|RestrictedModels/i.test(text)) {
    return Response.json(
      { error: "Yapay zekâ özellikleri şu anda kapalı.", code: "ai_unavailable" },
      { status: 503 },
    );
  }
  if (/rate limit|429/i.test(text)) {
    return Response.json({ error: "Yapay zekâ şu an çok yoğun, lütfen biraz sonra tekrar deneyin." }, { status: 429 });
  }
  return Response.json({ error: fallback }, { status: 502 });
}
