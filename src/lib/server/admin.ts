import { createClient } from "@supabase/supabase-js";

/**
 * İsteği yapan kişinin yönetici olup olmadığını Supabase'e sorar.
 * Tarayıcı, oturum açmış yöneticinin erişim belirtecini `Authorization: Bearer …` ile gönderir;
 * yetki kararı veritabanındaki `is_admin()` işlevine aittir (servis anahtarı kullanılmaz).
 */
export async function yoneticiMi(req: Request): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!url || !key || !token) return false;
  const sb = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: kullanici, error } = await sb.auth.getUser(token);
  if (error || !kullanici.user) return false;
  const { data } = await sb.rpc("is_admin");
  return data === true;
}

export const yetkisiz = () => Response.json({ error: "Bu işlem için yönetici girişi gerekir." }, { status: 401 });
