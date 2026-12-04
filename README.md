# Velora Concept

Premium mobilya sitesi. Müşteri, mobilyayı satın almadan önce **kendi odasında, gerçek ölçüsünde** görür.

| Katman | Teknoloji |
| --- | --- |
| Ön yüz | Next.js 16 (App Router) · React 19 · Tailwind CSS 4 — Vercel |
| 3D / AR | three.js · React Three Fiber · `<model-viewer>` (WebXR, Scene Viewer, Quick Look) |
| Arka uç | Supabase (Postgres + RLS): katalog, kayıtlı tasarımlar, teklif talepleri |

## Sayfalar

- `/` — ana sayfa
- `/koleksiyon` — ürün listesi
- `/urun/[slug]` — ürün detayı, 3D inceleme, AR
- `/evinde-dene` — **Oda Stüdyosu**
- `/teklif` — teklif listesi ve talep formu

## Evinde Dene — dört yöntem

1. **Ölçülerle** — en / boy / tavan yüksekliği girilir, duvar rengi ve zemin seçilir; mobilyalar sürüklenir, döndürülür, duvara yaslanır. Tavana sığmayan ürün için uyarı verilir.
2. **3D Tarama** — telefonla taranan oda (`.glb`) yüklenir; mobilyalar taramanın içine yerleştirilir. Ölçek, yön ve zemin seviyesi ayarlanabilir.
3. **Fotoğraf** — oda fotoğrafı yüklenir; kamera yüksekliği / eğimi / görüş açısı ile zemin ızgarası hizalanır, mobilya fotoğrafa perspektifiyle oturur.
4. **Canlı AR** — telefonda mobilya gerçek ölçüsüyle zemine yerleşir. Masaüstünde karekod gösterilir.

Fotoğraf ve tarama dosyaları yalnızca kullanıcının tarayıcısında açılır, sunucuya yüklenmez.
Tasarım (oda ölçüleri + yerleşim) bağlantıyla paylaşılabilir ve teklif talebine eklenir.

## Kurulum

```bash
npm install
cp .env.example .env.local   # Supabase URL ve anon/publishable anahtarı
npm run dev
```

Supabase tanımlı değilse site `src/lib/products.ts` içindeki katalogla çalışır; tasarım kaydetme ve teklif formu devre dışı kalır.

### Veritabanı

`supabase/migrations/0001_init.sql` şemayı, `supabase/seed.sql` katalog verisini içerir.

- `products` — herkese açık okuma
- `designs` — herkes ekleyebilir; okuma yalnızca kimlikle (`get_design`)
- `inquiries` — herkes ekleyebilir; okuma yalnızca Supabase panelinden

### 3D modeller

Modeller `src/lib/furniture/builders.ts` içinde katalog ölçülerine göre kodla üretilir:

```bash
npm run models   # public/models/*.glb dosyalarını yeniden üretir (Playwright + Chromium gerekir)
```

## Yönetim paneli (`/admin`)

Yeni ürünler panelden eklenir: ad, ölçüler (G × Y × D cm), kategori ve fotoğraflar girilir; kayıtta fotoğraflar Supabase Storage'a (`urunler` deposu) yüklenir, ana fotoğraftan yapay zekâ ürünün düz ön görünüşünü çıkarır (`/api/admin/on-gorunus`), tarayıcı bu görünüşü siluete çevirip gerçek ölçülerde dokulu bir GLB üretir (`src/lib/admin/model3d.ts`) ve ürün mağazada ve stüdyoda hemen görünür. İsteyen kendi GLB dosyasını da yükleyebilir (1 birim = 1 metre, orijin taban merkezinde, ön yüz +Z). "Talepler" sekmesi siparişleri ve satış sonrası taleplerini listeler.

Kurulum (bir kez):

1. Supabase → SQL Editor'da `supabase/migrations/0002_yonetim.sql` dosyasını çalıştırın; son satırdaki `yonetici@ornek.com` yerine kendi e-postanızı yazın.
2. Supabase → Authentication → Users → **Add user**: aynı e-posta ve bir şifre, "Auto Confirm User" işaretli.
3. `/admin` adresinden bu e-posta ve şifreyle girin.

## Yapılacaklar

- **Yapay zekâ özelliklerini aç (AI Gateway kredisi bekleniyor).** "Odam" akışındaki otomatik oda ölçümü (`/api/oda-analiz`, `google/gemini-3-flash`) ve "Yapay Zekâ Fotoğrafı" (`/api/ai-render`, `google/gemini-3.1-flash-image`) kodda hazır; Vercel ekibinin (WhiteGrupAs) AI Gateway bakiyesi ücretsiz katmanda olduğu için şu an `ai_unavailable` dönüyor. Kredi yüklenince kod değişmeden açılır; ardından canlıda bir oda fotoğrafıyla iki uç nokta test edilmeli ve AI Gateway'de aylık bütçe sınırı kontrol edilmeli.
- **Velora Asistan'ı aç (Claude API anahtarı bekleniyor).** Sol alttaki canlı sohbet (`src/components/Asistan.tsx`, `/api/asistan`, `claude-opus-5-5`, düşük effort, akışlı yanıt, IP başına 10 dakikada 20 mesaj) Vercel'de `ANTHROPIC_API_KEY` ortam değişkeni tanımlanınca çalışır; tanımlı değilken ziyaretçiyi SSS ve destek formuna yönlendirir. Anahtar koda ya da sohbete yazılmaz. Anthropic Console'da aylık harcama sınırı konmalı.
- **Firma bilgileri.** `src/lib/firma.ts` (ünvan, adres, telefon, e-posta, MERSİS, vergi) doldurulunca yasal sayfalar ve altbilgi kendiliğinden güncellenir; yasal metinler bir hukukçuya kontrol ettirilmeli.
- **Online ödeme.** Sipariş şu an talep olarak `inquiries` tablosuna düşüyor; ürün fiyatları ve ödeme sağlayıcısı (iyzico / PayTR / Stripe) belirlenince ödeme adımı eklenecek.
