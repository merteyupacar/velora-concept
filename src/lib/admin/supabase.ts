"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let istemci: SupabaseClient | null = null;

/** Yönetim paneli istemcisi: oturum bu tarayıcıda saklanır; yetkiler veritabanındaki RLS kurallarıyla sınırlıdır. */
export function yonetimIstemcisi() {
  if (!url || !key) return null;
  istemci ??= createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "velora-yonetim" },
  });
  return istemci;
}

export const DEPO = "urunler";

/** Oturum belirteciyle yönetici uç noktasına istek. */
export async function yoneticiIstegi(yol: string, govde: unknown) {
  const sb = yonetimIstemcisi();
  const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
  const token = data.session?.access_token;
  const r = await fetch(yol, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(govde ?? {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "İstek başarısız oldu.");
  return j;
}

/** Dosyayı ürün deposuna yükler ve herkese açık adresini döndürür. */
export async function dosyaYukle(yol: string, dosya: Blob, tur: string) {
  const sb = yonetimIstemcisi();
  if (!sb) throw new Error("Supabase yapılandırılmamış.");
  const { error } = await sb.storage.from(DEPO).upload(yol, dosya, { contentType: tur, upsert: false, cacheControl: "31536000" });
  if (error) throw new Error(`Dosya yüklenemedi: ${error.message}`);
  return sb.storage.from(DEPO).getPublicUrl(yol).data.publicUrl;
}

const TR: Record<string, string> = { ç: "c", ğ: "g", ı: "i", İ: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };

export function slugYap(s: string) {
  return s
    .toLocaleLowerCase("tr")
    .replace(/[çğıİöşüâîû]/g, (h) => TR[h] ?? h)
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
