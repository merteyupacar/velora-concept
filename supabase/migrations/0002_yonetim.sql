-- Velora Concept — yönetim paneli (tekrar çalıştırılabilir)
-- Supabase SQL Editor'e yapıştırıp Run'a basın. Son satırdaki e-postayı kendi yönetici e-postanızla değiştirin.

-- 1) Yöneticiler: yalnızca bu listedeki e-postalar panele girip ürün düzenleyebilir
create table if not exists public.admins (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- 2) Ürünler: duvar / zemin bilgisi; yönetici tüm ürünleri görür ve düzenler
alter table public.products add column if not exists mount text check (mount in ('wall', 'floor'));
alter table public.products add column if not exists dims_note text;
alter table public.products add column if not exists unknown_dims text[] not null default '{}';
alter table public.products add column if not exists updated_at timestamptz not null default now();

grant select, insert, update, delete on public.products to authenticated;

drop policy if exists "products_admin_read" on public.products;
create policy "products_admin_read" on public.products
  for select to authenticated using (public.is_admin());

drop policy if exists "products_admin_insert" on public.products;
create policy "products_admin_insert" on public.products
  for insert to authenticated with check (public.is_admin());

drop policy if exists "products_admin_update" on public.products;
create policy "products_admin_update" on public.products
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "products_admin_delete" on public.products;
create policy "products_admin_delete" on public.products
  for delete to authenticated using (public.is_admin());

-- 3) Talepler: yönetici okur ve durumunu günceller
grant select, update on public.inquiries to authenticated;

drop policy if exists "inquiries_admin_read" on public.inquiries;
create policy "inquiries_admin_read" on public.inquiries
  for select to authenticated using (public.is_admin());

drop policy if exists "inquiries_admin_update" on public.inquiries;
create policy "inquiries_admin_update" on public.inquiries
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- 4) Dosya deposu: ürün fotoğrafları ve 3D modeller (herkes okur, yalnızca yönetici yükler)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('urunler', 'urunler', true, 26214400, array['image/jpeg', 'image/png', 'image/webp', 'model/gltf-binary', 'application/octet-stream'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "urunler_admin_insert" on storage.objects;
create policy "urunler_admin_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'urunler' and public.is_admin());

drop policy if exists "urunler_admin_update" on storage.objects;
create policy "urunler_admin_update" on storage.objects
  for update to authenticated using (bucket_id = 'urunler' and public.is_admin());

drop policy if exists "urunler_admin_delete" on storage.objects;
create policy "urunler_admin_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'urunler' and public.is_admin());

-- 5) İlk yönetici: kendi e-postanızla değiştirin (küçük harf)
insert into public.admins (email) values ('yonetici@ornek.com') on conflict do nothing;
