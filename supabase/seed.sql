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
