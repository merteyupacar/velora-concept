-- Velora Concept — tek seferlik kurulum (şema + katalog). Supabase SQL Editor'e yapıştırıp Run'a basın.

-- Velora Concept — başlangıç şeması
-- products  : katalog (herkese açık okuma)
-- designs   : "Evinde Dene" stüdyosunda kaydedilen oda tasarımları
-- inquiries : teklif / sipariş talepleri (yalnızca ekleme; okuma panelden)

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  code text not null,
  name text not null,
  category text not null,
  tagline text,
  description text not null,
  width_cm integer not null check (width_cm > 0),
  height_cm integer not null check (height_cm > 0),
  depth_cm integer not null check (depth_cm > 0),
  materials text[] not null default '{}',
  image_url text not null,
  image_width integer,
  image_height integer,
  detail_image_url text,
  model_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.designs (
  id uuid primary key default gen_random_uuid(),
  room jsonb not null,
  items jsonb not null,
  created_at timestamptz not null default now(),
  constraint designs_items_is_array check (jsonb_typeof(items) = 'array'),
  constraint designs_items_limit check (jsonb_array_length(items) <= 60),
  constraint designs_size_limit check (pg_column_size(room) < 8000 and pg_column_size(items) < 24000)
);

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone text not null check (char_length(phone) between 7 and 30),
  email text check (email is null or char_length(email) <= 200),
  city text check (city is null or char_length(city) <= 80),
  message text check (message is null or char_length(message) <= 2000),
  items jsonb not null default '[]'::jsonb,
  design_id uuid references public.designs (id) on delete set null,
  status text not null default 'yeni',
  created_at timestamptz not null default now(),
  constraint inquiries_items_is_array check (jsonb_typeof(items) = 'array'),
  constraint inquiries_items_limit check (jsonb_array_length(items) <= 60 and pg_column_size(items) < 16000)
);

create index if not exists inquiries_created_at_idx on public.inquiries (created_at desc);
create index if not exists inquiries_design_id_idx on public.inquiries (design_id);

alter table public.products enable row level security;
alter table public.designs enable row level security;
alter table public.inquiries enable row level security;

-- Veri API'si yetkileri (yeni projelerde tablolar API'ye kendiliğinden açılmayabilir)
grant usage on schema public to anon, authenticated;
grant select on public.products to anon, authenticated;
grant insert on public.designs to anon, authenticated;
grant insert on public.inquiries to anon, authenticated;

-- Katalog: herkes aktif ürünleri okuyabilir
create policy "products_public_read" on public.products
  for select to anon, authenticated using (is_active);

-- Tasarımlar: herkes kaydedebilir; listeleme yok, okuma yalnızca kimlik (uuid) ile get_design üzerinden
create policy "designs_public_insert" on public.designs
  for insert to anon, authenticated with check (true);

-- Talepler: herkes gönderebilir; okuma yalnızca Supabase paneli / servis anahtarı ile
create policy "inquiries_public_insert" on public.inquiries
  for insert to anon, authenticated with check (status = 'yeni');

create or replace function public.get_design(design_id uuid)
returns table (id uuid, room jsonb, items jsonb, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.room, d.items, d.created_at
  from public.designs d
  where d.id = design_id;
$$;

revoke all on function public.get_design(uuid) from public;
grant execute on function public.get_design(uuid) to anon, authenticated;

-- Katalog başlangıç verisi (görseller ve 3D modeller sitenin /public klasöründen sunulur)
insert into public.products
  (slug, code, name, category, tagline, description, width_cm, height_cm, depth_cm, materials,
   image_url, image_width, image_height, detail_image_url, model_url, sort_order)
values
  ('mokka-kahve-kosesi', 'VC-29', 'Mokka Kahve Köşesi', 'Kahve Köşesi',
   'Sıcak ışıkla aydınlanan vitrin ve açık tezgâh',
   'Cam kapaklı üst raflar fincanları sergiler. Sıcak ışık açık tezgâhı aydınlatırken, geniş çekmece ve alt dolaplar kahve ekipmanlarına yer açar.',
   130, 220, 40, array['MDFLam gövde'],
   '/images/products/mokka-main.jpg', 706, 1024, '/images/products/mokka-detail.jpg', '/models/mokka-kahve-kosesi.glb', 1),
  ('arden-ahsap-konsol', 'VC-36', 'Arden Ahşap Konsol', 'Konsol',
   'Yatay damarlı, kulpsuz alçak gövde',
   'Kulpsuz ön paneller, ahşabın yatay damarlarını öne çıkarır. Kısa ayaklar alçak gövdeyi tamamlar.',
   160, 40, 35, array['Ahşap gövde'],
   '/images/products/arden-main.jpg', 963, 819, '/images/products/arden-detail.jpg', '/models/arden-ahsap-konsol.glb', 2),
  ('luna-puf', 'VC-9', 'Luna Puf', 'Puf',
   'Lake gövdenin kıvrımında kazayağı minder',
   'Siyah lake boyalı ahşap gövde, oturma minderini iki yandan sarar. Kahverengi ve krem tonlarındaki kazayağı deseni, gövdenin kıvrımını öne çıkarır.',
   60, 42, 45, array['Lake boyalı ahşap gövde', 'Kazayağı desenli dokuma kumaş'],
   '/images/products/luna-main.jpg', 928, 966, '/images/products/luna-detail.jpg', '/models/luna-puf.glb', 3),
  ('lavin-gardirop', 'VC-14', 'Lavin Gardırop', 'Gardırop',
   'İnce çerçeveler, dikey kanallar, uzun ahşap kulplar',
   'İnce çerçeveler, membran kapakların düz yüzeyini çevreler. Ahşap tonlu uzun kulplar, alt panellerdeki dikey kanallarla aynı doğrultuda uzanır.',
   180, 280, 55, array['MDFLam gövde', 'Membran kapak'],
   '/images/products/lavin-main.jpg', 845, 989, '/images/products/lavin-detail.jpg', '/models/lavin-gardirop.glb', 4)
on conflict (slug) do nothing;
