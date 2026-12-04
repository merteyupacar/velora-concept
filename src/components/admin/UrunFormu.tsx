"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ModelViewer } from "@/components/ModelViewer";
import { toJpegDataUrl } from "@/lib/rooms";
import { model3dUret } from "@/lib/admin/model3d";
import { dosyaYukle, slugYap, yonetimIstemcisi, yoneticiIstegi } from "@/lib/admin/supabase";
import { tumUrunler, type UrunSatiri } from "./UrunListesi";

const DUVAR_KATEGORILERI = ["Ayna", "Tablo", "Raf"];

type Form = {
  name: string;
  code: string;
  category: string;
  tagline: string;
  description: string;
  width_cm: string;
  height_cm: string;
  depth_cm: string;
  dims_note: string;
  materials: string;
  mount: "floor" | "wall";
  sort_order: string;
  is_active: boolean;
};

const BOS: Form = {
  name: "",
  code: "",
  category: "",
  tagline: "",
  description: "",
  width_cm: "",
  height_cm: "",
  depth_cm: "",
  dims_note: "",
  materials: "",
  mount: "floor",
  sort_order: "",
  is_active: true,
};

type Foto = { dosya: Blob; onizleme: string; w: number; h: number } | null;
type Model = { blob: Blob; url: string; kesim?: string; onGorunus?: string } | null;
type Adim = { metin: string; durum: "bekliyor" | "calisiyor" | "tamam" | "hata" };

async function fotoHazirla(f: File): Promise<NonNullable<Foto>> {
  const data = await toJpegDataUrl(f, 1600, 0.88);
  const img = new Image();
  img.src = data;
  await img.decode();
  return { dosya: await (await fetch(data)).blob(), onizleme: data, w: img.naturalWidth, h: img.naturalHeight };
}

export function UrunFormu() {
  const params = useSearchParams();
  const router = useRouter();
  const duzenlenen = params.get("slug");

  const [mevcut, setMevcut] = useState<UrunSatiri | null>(null);
  const [kategoriler, setKategoriler] = useState<string[]>([]);
  const [sonrakiSira, setSonrakiSira] = useState(100);
  const [f, setF] = useState<Form>(BOS);
  const [ana, setAna] = useState<Foto>(null);
  const [detay, setDetay] = useState<Foto>(null);
  const [model, setModel] = useState<Model>(null);
  const [modelUret, setModelUret] = useState<"yok" | "calisiyor">("yok");
  const [adimlar, setAdimlar] = useState<Adim[]>([]);
  const [hata, setHata] = useState<string | null>(null);
  const [bitti, setBitti] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(true);
  const glbRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let canli = true;
    tumUrunler()
      .then((liste) => {
        if (!canli) return;
        setKategoriler([...new Set(liste.map((u) => u.category))].sort((a, b) => a.localeCompare(b, "tr")));
        setSonrakiSira(Math.max(0, ...liste.map((u) => u.sort_order)) + 1);
        const u = duzenlenen ? liste.find((x) => x.slug === duzenlenen) : null;
        if (u) {
          setMevcut(u);
          setF({
            name: u.name,
            code: u.code,
            category: u.category,
            tagline: u.tagline ?? "",
            description: u.description ?? "",
            width_cm: String(u.width_cm),
            height_cm: String(u.height_cm),
            depth_cm: String(u.depth_cm),
            dims_note: u.dims_note ?? "",
            materials: (u.materials ?? []).join(", "),
            mount: u.mount === "wall" ? "wall" : "floor",
            sort_order: String(u.sort_order),
            is_active: u.is_active,
          });
        }
      })
      .catch((e) => setHata(e.message))
      .finally(() => canli && setYukleniyor(false));
    return () => {
      canli = false;
    };
  }, [duzenlenen]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const slug = mevcut?.slug ?? slugYap(f.name);
  const olcu = { w: Number(f.width_cm), h: Number(f.height_cm), d: Number(f.depth_cm) };
  const olcuTamam = olcu.w > 0 && olcu.h > 0 && olcu.d > 0;
  const anaFoto = ana?.onizleme ?? mevcut?.image_url ?? null;
  const modelOnizleme = model?.url ?? mevcut?.model_url ?? null;

  const eksikler = useMemo(() => {
    const l: string[] = [];
    if (f.name.trim().length < 2) l.push("ürün adı");
    if (!f.code.trim()) l.push("ürün kodu");
    if (!f.category.trim()) l.push("kategori");
    if (!olcuTamam) l.push("ölçüler");
    if (!anaFoto) l.push("ana fotoğraf");
    return l;
  }, [f, olcuTamam, anaFoto]);

  function adim(i: number, durum: Adim["durum"]) {
    setAdimlar((l) => l.map((a, k) => (k === i ? { ...a, durum } : a)));
  }

  /** Ana fotoğraftan 3D model üretir (yapay zekâ ön görünüşü + siluet uzatma). */
  async function ucBoyutUret(): Promise<NonNullable<Model>> {
    if (!anaFoto) throw new Error("Önce ana fotoğrafı yükleyin.");
    if (!olcuTamam) throw new Error("Önce ölçüleri girin.");
    const kaynak = await toJpegDataUrl(ana?.dosya ?? anaFoto, 1280, 0.9);
    const { image } = await yoneticiIstegi("/api/admin/on-gorunus", {
      image: kaynak,
      name: f.name,
      category: f.category,
      width_cm: olcu.w,
      height_cm: olcu.h,
      mount: f.mount,
    });
    const { glb, kesim } = await model3dUret({ onGorunus: image, width_cm: olcu.w, height_cm: olcu.h, depth_cm: olcu.d, ad: f.name });
    if (model?.url) URL.revokeObjectURL(model.url);
    const yeni = { blob: glb, url: URL.createObjectURL(glb), kesim, onGorunus: image };
    setModel(yeni);
    return yeni;
  }

  async function ucBoyutDugmesi() {
    setHata(null);
    setModelUret("calisiyor");
    try {
      await ucBoyutUret();
    } catch (e) {
      setHata(e instanceof Error ? e.message : "3D model üretilemedi.");
    } finally {
      setModelUret("yok");
    }
  }

  async function kaydet(e: FormEvent) {
    e.preventDefault();
    if (eksikler.length) return setHata(`Eksik: ${eksikler.join(", ")}.`);
    if (!slug) return setHata("Ürün adından adres üretilemedi.");
    const sb = yonetimIstemcisi()!;
    setHata(null);
    setBitti(null);

    const ucBoyutGerekli = !model && (!mevcut?.model_url || !!ana);
    const plan: Adim[] = [
      ...(ana || detay ? [{ metin: "Fotoğraflar yükleniyor", durum: "bekliyor" as const }] : []),
      ...(ucBoyutGerekli ? [{ metin: "3D model yapay zekâyla üretiliyor (20-40 sn)", durum: "bekliyor" as const }] : []),
      ...(model || ucBoyutGerekli ? [{ metin: "3D model yükleniyor", durum: "bekliyor" as const }] : []),
      { metin: "Ürün kaydediliyor", durum: "bekliyor" },
      { metin: "Site güncelleniyor", durum: "bekliyor" },
    ];
    setAdimlar(plan);
    let i = 0;
    const damga = Date.now().toString(36);
    try {
      let image_url = mevcut?.image_url ?? "";
      let image_width = mevcut?.image_width ?? 1000;
      let image_height = mevcut?.image_height ?? 1000;
      let detail_image_url = mevcut?.detail_image_url ?? null;
      if (ana || detay) {
        adim(i, "calisiyor");
        if (ana) {
          image_url = await dosyaYukle(`${slug}/${damga}-ana.jpg`, ana.dosya, "image/jpeg");
          image_width = ana.w;
          image_height = ana.h;
        }
        if (detay) detail_image_url = await dosyaYukle(`${slug}/${damga}-detay.jpg`, detay.dosya, "image/jpeg");
        adim(i++, "tamam");
      }

      let model_url = mevcut?.model_url ?? null;
      let m = model;
      if (ucBoyutGerekli) {
        adim(i, "calisiyor");
        m = await ucBoyutUret();
        adim(i++, "tamam");
      }
      if (m) {
        adim(i, "calisiyor");
        model_url = await dosyaYukle(`${slug}/${damga}-model.glb`, m.blob, "model/gltf-binary");
        adim(i++, "tamam");
      }

      adim(i, "calisiyor");
      const satir = {
        slug,
        code: f.code.trim(),
        name: f.name.trim(),
        category: f.category.trim(),
        tagline: f.tagline.trim(),
        description: f.description.trim() || f.tagline.trim() || f.name.trim(),
        width_cm: Math.round(olcu.w),
        height_cm: Math.round(olcu.h),
        depth_cm: Math.round(olcu.d),
        dims_note: f.dims_note.trim() || null,
        materials: f.materials
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        mount: f.mount,
        image_url,
        image_width,
        image_height,
        detail_image_url,
        model_url,
        sort_order: Number(f.sort_order) || sonrakiSira,
        is_active: f.is_active,
        updated_at: new Date().toISOString(),
      };
      const { error } = await sb.from("products").upsert(satir, { onConflict: "slug" });
      if (error) throw new Error(`Kaydedilemedi: ${error.message}`);
      adim(i++, "tamam");

      adim(i, "calisiyor");
      await yoneticiIstegi("/api/admin/yenile", {});
      adim(i++, "tamam");

      setBitti(slug);
      setAna(null);
      setDetay(null);
      setModel(null);
      setMevcut((x) => ({ ...(x ?? ({} as UrunSatiri)), ...satir, id: x?.id ?? slug, kaynak: "veritabani", unknown_dims: [] }) as UrunSatiri);
      if (!duzenlenen) router.replace(`/admin/urun?slug=${slug}`);
    } catch (err) {
      adim(i, "hata");
      setHata(err instanceof Error ? err.message : "Kaydedilemedi.");
    }
  }

  const calisiyor = adimlar.some((a) => a.durum === "calisiyor");

  if (yukleniyor) return <p className="text-sm text-clay">Yükleniyor…</p>;
  if (duzenlenen && !mevcut) return <p className="text-sm text-clay">Ürün bulunamadı. <Link href="/admin" className="underline">Ürünlere dön</Link></p>;

  return (
    <form onSubmit={kaydet} className="pb-24">
      <Link href="/admin" className="text-xs font-semibold text-clay hover:text-accent">
        ← Ürünler
      </Link>
      <h1 className="display mt-2 text-5xl">{mevcut ? mevcut.name : "Yeni ürün"}</h1>
      {mevcut && (
        <p className="mt-1 text-xs text-clay">
          Adres: /urun/{mevcut.slug} ·{" "}
          <a href={`/urun/${mevcut.slug}`} target="_blank" className="font-semibold underline">
            sitede gör ↗
          </a>
        </p>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <Bolum baslik="Ürün bilgileri">
            <div className="grid gap-4 sm:grid-cols-2">
              <Alan etiket="Ürün adı *" className="sm:col-span-2">
                <input className="field" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={80} placeholder="Ör. Nova Ahşap Konsol" />
                {!mevcut && f.name && <span className="mt-1 block text-[0.68rem] text-clay">Adres: /urun/{slug}</span>}
              </Alan>
              <Alan etiket="Ürün kodu *">
                <input className="field" value={f.code} onChange={(e) => set("code", e.target.value)} maxLength={20} placeholder="VC-50" />
              </Alan>
              <Alan etiket="Kategori *">
                <input
                  className="field"
                  list="kategoriler"
                  value={f.category}
                  onChange={(e) => {
                    set("category", e.target.value);
                    if (!mevcut) set("mount", DUVAR_KATEGORILERI.includes(e.target.value) ? "wall" : "floor");
                  }}
                  placeholder="Konsol, Ayna, Gardırop…"
                />
                <datalist id="kategoriler">
                  {kategoriler.map((k) => (
                    <option key={k} value={k} />
                  ))}
                </datalist>
              </Alan>
              <Alan etiket="Kısa tanım" className="sm:col-span-2">
                <input className="field" value={f.tagline} onChange={(e) => set("tagline", e.target.value)} maxLength={120} placeholder="Tek cümlelik öne çıkan özellik" />
              </Alan>
              <Alan etiket="Açıklama" className="sm:col-span-2">
                <textarea className="field" rows={4} value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={1200} />
              </Alan>
              <Alan etiket="Malzemeler (virgülle ayırın)" className="sm:col-span-2">
                <input className="field" value={f.materials} onChange={(e) => set("materials", e.target.value)} placeholder="MDFLam gövde, Membran kapak" />
              </Alan>
            </div>
          </Bolum>

          <Bolum baslik="Ölçüler ve yerleşim">
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  ["width_cm", "En (cm) *"],
                  ["height_cm", "Yükseklik (cm) *"],
                  ["depth_cm", "Derinlik (cm) *"],
                ] as const
              ).map(([k, e]) => (
                <Alan key={k} etiket={e}>
                  <input className="field tabular-nums" inputMode="numeric" value={f[k]} onChange={(ev) => set(k, ev.target.value.replace(/[^\d.]/g, ""))} />
                </Alan>
              ))}
            </div>
            <Alan etiket="Ölçü notu" className="mt-4">
              <input className="field" value={f.dims_note} onChange={(e) => set("dims_note", e.target.value)} placeholder="Ör. Çerçeve dâhil dış ölçüler" />
            </Alan>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {(
                [
                  ["floor", "Zemine konur", "Gardırop, konsol, puf…"],
                  ["wall", "Duvara asılır", "Ayna, tablo, raf…"],
                ] as const
              ).map(([k, a, alt]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => set("mount", k)}
                  className={`rounded-2xl border p-3 text-left ${f.mount === k ? "border-ink bg-ink text-cream" : "border-ink/15 bg-white"}`}
                >
                  <span className="block text-sm font-semibold">{a}</span>
                  <span className={`text-[0.7rem] ${f.mount === k ? "text-cream/60" : "text-clay"}`}>{alt}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Alan etiket="Sıra">
                <input className="field tabular-nums" inputMode="numeric" value={f.sort_order} placeholder={String(sonrakiSira)} onChange={(e) => set("sort_order", e.target.value.replace(/\D/g, ""))} />
              </Alan>
              <label className="flex items-end gap-2 pb-3 text-sm font-semibold">
                <input type="checkbox" checked={f.is_active} onChange={(e) => set("is_active", e.target.checked)} className="h-5 w-5 accent-[#a67c45]" />
                Sitede yayında
              </label>
            </div>
          </Bolum>
        </div>

        <div className="space-y-6">
          <Bolum baslik="Fotoğraflar">
            <div className="grid grid-cols-2 gap-3">
              <FotoAlani etiket="Ana fotoğraf *" url={anaFoto} onSec={async (file) => setAna(await fotoHazirla(file))} />
              <FotoAlani etiket="Detay fotoğrafı" url={detay?.onizleme ?? mevcut?.detail_image_url ?? null} onSec={async (file) => setDetay(await fotoHazirla(file))} />
            </div>
            <p className="mt-3 text-[0.7rem] leading-relaxed text-clay">
              Ürünün önden ve tamamının göründüğü, net bir fotoğraf en iyi 3D sonucu verir. 3D model ana fotoğraftan üretilir.
            </p>
          </Bolum>

          <Bolum baslik="3D model">
            {modelOnizleme ? (
              <div className="overflow-hidden rounded-2xl bg-[#efe6d8]">
                <ModelViewer key={modelOnizleme} src={modelOnizleme} alt={`${f.name} 3D`} showAr={false} placement={f.mount} className="h-72 w-full" />
              </div>
            ) : (
              <div className="grid h-40 place-items-center rounded-2xl border border-dashed border-ink/20 bg-white text-center text-xs text-clay">
                <span>
                  Henüz 3D model yok.
                  <br />
                  Kaydettiğinizde ana fotoğraftan kendiliğinden üretilir.
                </span>
              </div>
            )}
            {model && <p className="mt-2 text-[0.7rem] font-semibold text-emerald-700">Yeni model hazır; kaydettiğinizde yayına alınır.</p>}
            {model?.kesim && (
              <details className="mt-2 text-[0.7rem] text-clay">
                <summary className="cursor-pointer font-semibold">Yapay zekâ ön görünüşü</summary>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={model.kesim} alt="" className="mt-2 max-h-48 rounded-xl bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:16px_16px]" />
              </details>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-sm btn-primary" onClick={ucBoyutDugmesi} disabled={modelUret === "calisiyor" || calisiyor || !anaFoto || !olcuTamam}>
                {modelUret === "calisiyor" ? "Üretiliyor… (20-40 sn)" : modelOnizleme ? "3D'yi Yeniden Üret" : "3D'yi Şimdi Üret"}
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => glbRef.current?.click()} disabled={calisiyor}>
                Kendi GLB’mi Yükle
              </button>
              <input
                ref={glbRef}
                type="file"
                accept=".glb,model/gltf-binary"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  if (model?.url) URL.revokeObjectURL(model.url);
                  setModel({ blob: file, url: URL.createObjectURL(file) });
                }}
              />
            </div>
            <p className="mt-2 text-[0.66rem] leading-relaxed text-clay">
              Otomatik model, ürünün ön görünüşünü gerçek ölçülerinde 3D gövdeye çevirir; odada fotoğraf gerçekliği için yapay zekâ ayrıca işler. Tasarımcıdan
              gelen ayrıntılı bir GLB varsa onu yükleyebilirsiniz (metre ölçeğinde, ön yüz +Z, taban y=0).
            </p>
          </Bolum>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#e2d3bb] bg-cream/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1300px] flex-wrap items-center gap-3 px-4 py-3 md:px-8">
          <div className="mr-auto min-w-0 text-xs">
            {adimlar.length > 0 ? (
              <ol className="flex flex-wrap gap-x-4 gap-y-1">
                {adimlar.map((a, k) => (
                  <li key={k} className={a.durum === "hata" ? "font-semibold text-accent-deep" : a.durum === "tamam" ? "text-emerald-700" : a.durum === "calisiyor" ? "font-semibold" : "text-clay"}>
                    {a.durum === "tamam" ? "✓" : a.durum === "calisiyor" ? "…" : a.durum === "hata" ? "✕" : "·"} {a.metin}
                  </li>
                ))}
              </ol>
            ) : eksikler.length ? (
              <span className="text-clay">Eksik: {eksikler.join(", ")}</span>
            ) : (
              <span className="text-clay">Hazır. Kaydettiğinizde ürün sitede, Odamda Dene’de ve AR’da görünür.</span>
            )}
            {hata && <p className="mt-1 font-semibold text-accent-deep">{hata}</p>}
            {bitti && !calisiyor && (
              <p className="mt-1 font-semibold text-emerald-700">
                Kaydedildi.{" "}
                <a className="underline" href={`/urun/${bitti}`} target="_blank">
                  Ürün sayfası ↗
                </a>{" "}
                ·{" "}
                <a className="underline" href={`/evinde-dene?urun=${bitti}`} target="_blank">
                  Odamda Dene ↗
                </a>
              </p>
            )}
          </div>
          <button type="submit" className="btn btn-accent" disabled={calisiyor || modelUret === "calisiyor"}>
            {calisiyor ? "Kaydediliyor…" : mevcut ? "Değişiklikleri Kaydet" : "Ürünü Ekle"}
          </button>
        </div>
      </div>
    </form>
  );
}

function Bolum({ baslik, children }: { baslik: string; children: ReactNode }) {
  return (
    <section className="rounded-[1.5rem] border border-[#e2d3bb] bg-white/80 p-5 md:p-6">
      <h2 className="text-[0.7rem] font-bold uppercase tracking-[0.18em] text-accent">{baslik}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Alan({ etiket, children, className = "" }: { etiket: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-xs font-semibold">{etiket}</span>
      {children}
    </label>
  );
}

function FotoAlani({ etiket, url, onSec }: { etiket: string; url: string | null; onSec: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold">{etiket}</p>
      <button type="button" onClick={() => ref.current?.click()} className="group relative block aspect-[4/5] w-full overflow-hidden rounded-2xl border border-dashed border-ink/25 bg-white">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full place-items-center text-xs text-clay">Fotoğraf seç</span>
        )}
        <span className="absolute inset-x-2 bottom-2 rounded-full bg-ink/80 py-1.5 text-center text-[0.68rem] font-semibold text-cream opacity-0 transition-opacity group-hover:opacity-100">
          Değiştir
        </span>
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onSec(file);
        }}
      />
    </div>
  );
}
