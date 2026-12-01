"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import type { Product } from "@/lib/products";
import { useSelection } from "@/lib/selection";
import { supabase } from "@/lib/supabase";
import { useHydrated } from "@/lib/useHydrated";
import { ModelViewer } from "@/components/ModelViewer";
import {
  ArrowRight,
  Camera,
  Check,
  Copy,
  Cube,
  ArrowDown,
  Sparkle,
  Download,
  Eye,
  Phone,
  Plus,
  Rotate,
  Ruler,
  Scan,
  Share,
  Trash,
  Upload,
} from "@/components/icons";
import { captureStage } from "./Scene";
import { MyRoom, PICK_ROOM_EVENT } from "./MyRoom";
import { toJpegDataUrl } from "@/lib/rooms";
import { PT_TARGET_SAMPLES } from "./PathTrace";
import { ROOM_LIMITS, useStudio, type RoomMode, type StudioProduct } from "./store";
import { floorOptions, wallOptions } from "./textures";

const Scene = dynamic(() => import("./Scene"), {
  ssr: false,
  loading: () => <StageNote>3D sahne hazırlanıyor…</StageNote>,
});

function StageNote({ children }: { children: ReactNode }) {
  return (
    <div className="grid h-full w-full place-items-center text-xs font-semibold tracking-[0.2em] text-clay">
      {children}
    </div>
  );
}

const modeTabs: { id: RoomMode; label: string; icon: typeof Ruler }[] = [
  { id: "foto", label: "Odam", icon: Camera },
  { id: "olcu", label: "Ölçülerle", icon: Ruler },
  { id: "ar", label: "Canlı AR", icon: Phone },
  { id: "tarama", label: "3D Tarama", icon: Scan },
];

const DEG = Math.PI / 180;

/* ------------------------------------------------------------------ */

function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-xs">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-clay">{format(value)}</span>
      </span>
      <input
        type="range"
        className="slider mt-1"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

function Section({ step, title, children }: { step: string; title: string; children: ReactNode }) {
  return (
    <section className="border-b border-ink/10 px-5 py-6 md:px-6">
      <h2 className="flex items-baseline gap-3">
        <span className="display text-xl text-accent">{step}</span>
        <span className="text-[0.8rem] font-bold uppercase tracking-[0.16em]">{title}</span>
      </h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function FileButton({
  accept,
  onFile,
  children,
  className = "btn btn-sm btn-primary w-full",
}: {
  accept: string;
  onFile: (f: File) => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.click()}>
        {children}
      </button>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </>
  );
}

function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize([e.contentRect.width, e.contentRect.height]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

const m = (v: number) => `${v.toFixed(2).replace(".", ",")} m`;

/* ------------------------------------------------------------------ */

export function Studio({ products }: { products: Product[] }) {
  const hydrated = useHydrated();
  const router = useRouter();
  const params = useSearchParams();

  const usable = useMemo(() => products.filter((p) => p.model_url), [products]);
  const catalog = useMemo(
    () => new Map<string, StudioProduct>(usable.map((p) => [p.slug, p])),
    [usable],
  );

  const mode = useStudio((s) => s.mode);
  const room = useStudio((s) => s.room);
  const photo = useStudio((s) => s.photo);
  const scan = useStudio((s) => s.scan);
  const items = useStudio((s) => s.items);
  const selectedId = useStudio((s) => s.selectedId);
  const view = useStudio((s) => s.view);
  const photoUrl = useStudio((s) => s.photoUrl);
  const photoAspect = useStudio((s) => s.photoAspect);
  const scanUrl = useStudio((s) => s.scanUrl);
  const scanName = useStudio((s) => s.scanName);
  const scanSize = useStudio((s) => s.scanSize);
  const scanError = useStudio((s) => s.scanError);
  const arSlug = useStudio((s) => s.arSlug);
  const activeRoomId = useStudio((s) => s.activeRoomId);
  const activeRoomName = useStudio((s) => s.activeRoomName);
  const renderActive = useStudio((s) => s.renderActive);
  const renderSamples = useStudio((s) => s.renderSamples);

  /* ---- fotoğraf çekimi (ışın izleme): kullanıcı başlatır, herhangi bir etkileşim durdurur ---- */
  const poke = useCallback(() => {
    if (useStudio.getState().renderActive) useStudio.getState().setRenderActive(false);
  }, []);
  useEffect(
    () =>
      useStudio.subscribe((s, p) => {
        if (
          s.renderActive &&
          (s.items !== p.items || s.room !== p.room || s.view !== p.view || s.viewNonce !== p.viewNonce || s.mode !== p.mode || s.scanUrl !== p.scanUrl)
        )
          s.setRenderActive(false);
      }),
    [],
  );
  const canShoot = items.length > 0 && (mode === "olcu" || (mode === "tarama" && Boolean(scanUrl)));
  const st = useStudio.getState;

  const [toast, setToast] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const categories = useMemo(() => [...new Set(usable.map((p) => p.category))].sort((a, b) => a.localeCompare(b, "tr")), [usable]);
  const listed = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr");
    return usable.filter(
      (p) =>
        (!cat || p.category === cat) &&
        (!q || `${p.name} ${p.code} ${p.category}`.toLocaleLowerCase("tr").includes(q)),
    );
  }, [usable, cat, query]);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "save" | "image" | "quote">(null);
  const [qr, setQr] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3800);
  }, []);

  const selected = items.find((i) => i.id === selectedId) ?? null;
  const selectedProduct = selected ? catalog.get(selected.slug) ?? null : null;
  const arProduct = catalog.get(arSlug ?? "") ?? (selectedProduct || catalog.get(items[0]?.slug ?? "")) ?? usable[0];

  /* ---- adres çubuğu parametreleri: ?urun= ?mod= ?tasarim= ---- */
  const handled = useRef(false);
  useEffect(() => {
    if (!hydrated || handled.current) return;
    handled.current = true;
    const slug = params.get("urun");
    const wantAr = params.get("mod") === "ar";
    const wantRoom = params.get("mod") === "oda";
    const designId = params.get("tasarim");
    const s = st();

    (async () => {
      if (designId && supabase) {
        const { data, error } = await supabase.rpc("get_design", { design_id: designId });
        const row = Array.isArray(data) ? data[0] : null;
        if (error || !row) {
          notify("Bu tasarım bulunamadı.");
        } else {
          const list = (row.items as { slug: string; x: number; z: number; y?: number; rot: number }[]).filter((i) =>
            catalog.has(i.slug),
          );
          s.loadDesign(row.room ?? {}, list);
          notify("Paylaşılan tasarım açıldı.");
        }
      }
      const p = slug ? catalog.get(slug) : null;
      if (p) {
        s.setArSlug(p.slug);
        if (wantAr) s.setMode("ar", catalog);
        else {
          if (st().mode === "ar") s.setMode("olcu", catalog);
          if (!st().items.some((i) => i.slug === p.slug)) s.addItem(p, catalog);
        }
      } else if (wantAr) {
        s.setMode("ar", catalog);
      } else if (wantRoom) {
        s.setMode("foto", catalog);
      }
      if (slug || wantAr || wantRoom || designId) router.replace("/evinde-dene", { scroll: false });
    })();
  }, [hydrated, params, catalog, router, notify, st]);

  /* ---- AR için karekod (masaüstünden telefona geçiş) ---- */
  useEffect(() => {
    if (mode !== "ar" || !arProduct) return;
    const url = `${window.location.origin}/evinde-dene?mod=ar&urun=${arProduct.slug}`;
    let alive = true;
    QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: "#1e1511", light: "#ffffff" } }).then(
      (d) => alive && setQr(d),
    );
    return () => {
      alive = false;
    };
  }, [mode, arProduct]);

  /* ---- klavye: Delete / R ---- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const s = st();
      const it = s.items.find((i) => i.id === s.selectedId);
      if (!it) return;
      const p = catalog.get(it.slug);
      if (e.key === "Delete" || e.key === "Backspace") s.removeItem(it.id);
      else if ((e.key === "r" || e.key === "R") && p) s.rotateItem(it.id, 90 * DEG, p);
      else if (e.key === "Escape") s.select(null);
      else if ((e.key === "PageUp" || e.key === "+") && p) s.liftItem(it.id, 0.05, p);
      else if ((e.key === "PageDown" || e.key === "-") && p) s.liftItem(it.id, -0.05, p);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [catalog, st]);

  /* ---- eylemler ---- */
  const onScan = (file: File) => {
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      st().setScanError("Lütfen .glb biçiminde bir 3D tarama dosyası seçin.");
      return;
    }
    st().loadScan(URL.createObjectURL(file), file.name);
    st().setMode("tarama", catalog);
  };

  async function saveDesign(): Promise<string | null> {
    if (!supabase) return null;
    const s = st();
    const id = crypto.randomUUID();
    const r3 = (v: number) => Math.round(v * 1000) / 1000;
    const { error } = await supabase.from("designs").insert({
      id,
      room: { v: 1, source: s.mode, ...s.room },
      items: s.items.map((i) => ({ slug: i.slug, x: r3(i.x), z: r3(i.z), y: r3(i.y ?? 0), rot: r3(i.rot) })),
    });
    return error ? null : id;
  }

  async function onShare() {
    if (!items.length) return notify("Önce odaya bir mobilya ekleyin.");
    setBusy("save");
    const id = await saveDesign();
    setBusy(null);
    if (!id) return notify("Tasarım şu anda kaydedilemedi.");
    const url = `${window.location.origin}/evinde-dene?tasarim=${id}`;
    setShareUrl(url);
    try {
      await navigator.clipboard.writeText(url);
      notify(
        mode === "olcu"
          ? "Tasarım kaydedildi, bağlantı kopyalandı."
          : "Yerleşim kaydedildi. Fotoğraf/tarama cihazınızda kalır; bağlantı ölçülü oda görünümünü açar.",
      );
    } catch {
      notify("Tasarım kaydedildi. Bağlantıyı aşağıdan kopyalayabilirsiniz.");
    }
  }

  async function onImage() {
    setBusy("image");
    const blob = await captureStage();
    setBusy(null);
    if (!blob) return notify("Görsel oluşturulamadı.");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "velora-evinde-dene.jpg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ---- yapay zekâ ile fotoğraf gerçekliğinde render ---- */
  const [ai, setAi] = useState<{ status: "idle" | "loading" | "done" | "error"; image?: string; before?: string; error?: string }>({
    status: "idle",
  });
  async function onAiRender() {
    setAi({ status: "loading" });
    try {
      const blob = await captureStage();
      if (!blob) throw new Error("Görüntü alınamadı.");
      const before = await toJpegDataUrl(blob, 1536, 0.88);
      setAi({ status: "loading", before });
      const r = await fetch("/api/ai-render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: before, slugs: [...new Set(items.map((i) => i.slug))], kind: mode === "foto" ? "photo" : "room" }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.image)
        throw new Error(
          j.code === "ai_unavailable"
            ? "Yapay zekâ fotoğrafı şu anda kullanılamıyor. Bu arada “Işık Hesapla” ile gerçekçi görüntü alabilir, odanızdakileri satın alabilirsiniz."
            : (j.error ?? "Fotoğraf üretilemedi."),
        );
      setAi({ status: "done", image: j.image, before });
    } catch (e) {
      setAi({ status: "error", error: e instanceof Error ? e.message : "Fotoğraf üretilemedi." });
    }
  }

  /* ---- fotoğraf modunda kendiliğinden gerçekçi görünüm ----
     Yerleşim 3 sn değişmeden kalınca sahne yapay zekâya gönderilir; sonuç sahnenin üzerine oturur.
     Yerleşim değişince anahtar tutmadığı için görüntü kendiliğinden kalkar. */
  const yerlesimKey = useMemo(
    () => (mode === "foto" && photoUrl && items.length ? photoUrl + "|" + items.map((i) => `${i.slug}:${i.x.toFixed(2)}:${i.z.toFixed(2)}:${i.rot.toFixed(2)}:${(i.y ?? 0).toFixed(2)}`).join(";") : ""),
    [mode, photoUrl, items],
  );
  const [gercek, setGercek] = useState<{ key: string; image?: string; kapali?: boolean; hata?: boolean }>({ key: "" });
  const [gercekYukleniyor, setGercekYukleniyor] = useState(false);
  const gercekSira = useRef(0);
  useEffect(() => {
    if (!yerlesimKey || gercek.key === yerlesimKey) return;
    const sira = ++gercekSira.current;
    const t = window.setTimeout(async () => {
      setGercekYukleniyor(true);
      try {
        const blob = await captureStage();
        if (!blob) throw new Error();
        const r = await fetch("/api/ai-render", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: await toJpegDataUrl(blob, 1536, 0.88), slugs: [...new Set(items.map((i) => i.slug))], kind: "photo" }),
        });
        const j = await r.json().catch(() => ({}));
        if (sira !== gercekSira.current) return;
        setGercek(r.ok && j.image ? { key: yerlesimKey, image: j.image } : { key: yerlesimKey, hata: true });
      } catch {
        if (sira === gercekSira.current) setGercek({ key: yerlesimKey, hata: true });
      } finally {
        if (sira === gercekSira.current) setGercekYukleniyor(false);
      }
    }, 3000);
    return () => window.clearTimeout(t);
  }, [yerlesimKey, gercek.key, items]);
  const gercekGorsel = gercek.key === yerlesimKey && yerlesimKey ? gercek.image : undefined;
  const gercekAcik = !!gercekGorsel && !gercek.kapali;

  async function onQuote() {
    setBusy("quote");
    const counts = new Map<string, number>();
    for (const i of items) counts.set(i.slug, (counts.get(i.slug) ?? 0) + 1);
    const id = items.length ? await saveDesign() : null;
    const sel = useSelection.getState();
    if (counts.size) sel.replace([...counts].map(([slug, qty]) => ({ slug, qty })), id);
    setBusy(null);
    router.push("/teklif");
  }

  /* ---- sahne kutusu (fotoğraf modunda fotoğrafın en-boy oranına oturur) ---- */
  const [stageRef, [sw, sh]] = useElementSize<HTMLDivElement>();
  let boxW = sw;
  let boxH = sh;
  if (mode === "foto" && photoUrl && sw && sh) {
    if (sw / sh > photoAspect) boxW = sh * photoAspect;
    else boxH = sw / photoAspect;
  }

  if (!hydrated) {
    return (
      <div className="h-[calc(100dvh-4.5rem)]">
        <StageNote>STÜDYO AÇILIYOR…</StageNote>
      </div>
    );
  }

  const tooTall =
    mode === "olcu"
      ? [...new Set(items.map((i) => i.slug))]
          .map((slug) => catalog.get(slug))
          .filter((p): p is StudioProduct => !!p && p.height_cm / 100 > room.height + 1e-6)
      : [];

  const hint =
    mode === "olcu"
      ? "Mobilyayı sürükleyin · boş alandan bakışı çevirin"
      : mode === "tarama"
        ? scanUrl
          ? "Mobilyayı sürükleyin · boş alandan taramayı çevirin"
          : "Odanızın 3D taramasını yükleyin"
        : mode === "foto"
          ? photoUrl
            ? "Izgarayı zemininize oturtun, mobilyayı sürükleyin"
            : "Odanızın bir fotoğrafını yükleyin"
          : "Telefonunuzda mobilyayı gerçek ölçüsüyle odanıza yerleştirin";

  return (
    <div className="flex flex-col lg:h-[calc(100dvh-4.5rem)] lg:flex-row">
      {/* ───────────── Sahne ───────────── */}
      <div className="sticky top-[4.5rem] z-10 order-1 h-[56dvh] bg-[#e9e0d2] lg:static lg:order-2 lg:h-auto lg:flex-1">
        <div
          ref={stageRef}
          className="relative grid h-full w-full place-items-center overflow-hidden"
          onPointerDownCapture={poke}
          onWheelCapture={poke}
          onPointerMoveCapture={(e) => {
            if (e.buttons) poke();
          }}
        >
          {mode === "ar" ? (
            arProduct?.model_url ? (
              <ModelViewer
                key={arProduct.slug}
                src={arProduct.model_url}
                alt={`${arProduct.name} 3D model`}
                className="h-full w-full"
                autoRotate={false}
                placement={arProduct.mount === "wall" ? "wall" : "floor"}
              />
            ) : (
              <StageNote>Bu ürün için 3D model yok.</StageNote>
            )
          ) : mode === "foto" && !photoUrl ? (
            <div className="mx-5 max-w-md rounded-[1.75rem] border border-dashed border-ink/30 bg-cream/70 p-8 text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-ink text-cream">
                <Camera width={22} height={22} />
              </span>
              <p className="display mt-5 text-3xl">Odanızın fotoğrafı</p>
              <p className="mt-2 text-sm leading-relaxed text-clay">
                Zeminin göründüğü, göz hizasından çekilmiş bir fotoğraf en iyi sonucu verir.
              </p>
              <button type="button" className="btn btn-accent mt-6" onClick={() => window.dispatchEvent(new Event(PICK_ROOM_EVENT))}>
                <Upload /> Odamın Fotoğrafını Yükle
              </button>
              <button type="button" className="mt-4 block w-full text-xs font-semibold text-clay underline underline-offset-4 hover:text-accent" onClick={() => st().setMode("olcu", catalog)}>
                Fotoğrafım yok, ölçülerle başlayacağım
              </button>
            </div>
          ) : (
            <div className="relative" style={{ width: boxW || "100%", height: boxH || "100%" }}>
              {mode === "foto" && photoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl} alt="Odanızın fotoğrafı" className="absolute inset-0 h-full w-full select-none object-fill" draggable={false} />
              )}
              <div className="absolute inset-0">
                <Scene catalog={catalog} />
              </div>
              {gercekAcik && (
                <button
                  type="button"
                  className="rise absolute inset-0 z-[5] cursor-pointer"
                  onClick={() => setGercek((g) => ({ ...g, kapali: true }))}
                  title="Düzenlemek için dokunun"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={gercekGorsel} alt="Mobilyalarımızla odanızın gerçekçi görünümü" className="h-full w-full select-none object-fill" draggable={false} />
                </button>
              )}
              {mode === "foto" && yerlesimKey && (gercekYukleniyor || gercekGorsel) && (
                <div className="absolute bottom-4 left-1/2 z-[6] flex w-max max-w-[94%] -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink/90 p-1.5 text-cream shadow-xl backdrop-blur">
                  {gercekYukleniyor ? (
                    <span className="flex items-center gap-2 px-3 py-1.5 text-[0.72rem] font-semibold">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#d4ab6c]/30 border-t-[#d4ab6c]" />
                      Gerçekçi görünüm hazırlanıyor…
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setGercek((g) => ({ ...g, kapali: false }))}
                        className={`rounded-full px-3.5 py-1.5 text-[0.72rem] font-semibold ${gercekAcik ? "bg-gradient-to-b from-[#f3dfb1] to-[#c79a5c] text-ink" : "text-cream/70 hover:text-cream"}`}
                      >
                        Gerçekçi
                      </button>
                      <button
                        type="button"
                        onClick={() => setGercek((g) => ({ ...g, kapali: true }))}
                        className={`rounded-full px-3.5 py-1.5 text-[0.72rem] font-semibold ${!gercekAcik ? "bg-cream text-ink" : "text-cream/70 hover:text-cream"}`}
                      >
                        Düzenle
                      </button>
                      {gercekAcik && (
                        <a href={gercekGorsel} download="velora-odam.png" className="rounded-full px-3 py-1.5 text-[0.72rem] font-semibold text-cream/70 hover:text-cream">
                          İndir
                        </a>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* üst bilgi */}
          <div className="pointer-events-none absolute left-4 top-4 flex max-w-[calc(100%-10.5rem)] flex-col gap-2 lg:max-w-[70%]">
            <span className="hidden w-max max-w-full truncate rounded-full bg-cream/90 px-3.5 py-2 text-[0.72rem] font-semibold text-cocoa shadow-sm backdrop-blur sm:block">
              {hint}
            </span>
            {tooTall.map((p) => (
              <span key={p.slug} className="w-max max-w-full rounded-2xl bg-accent px-3.5 py-2 text-[0.72rem] font-semibold leading-snug text-white shadow-sm">
                {p.name} ({p.height_cm} cm) tavanınızdan ({Math.round(room.height * 100)} cm) yüksek
              </span>
            ))}
          </div>

          {(mode === "olcu" || (mode === "tarama" && scanUrl) || (mode === "foto" && photoUrl)) && (
            <div className="absolute right-4 top-4 z-10 flex flex-col items-end gap-2">
            {mode !== "foto" && (
            <div className="flex rounded-full bg-cream/90 p-1 shadow-sm backdrop-blur">
              {(mode === "olcu" ? (["ic", "perspektif", "ust"] as const) : (["perspektif", "ust"] as const)).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => st().setView(v)}
                  className={`rounded-full px-3.5 py-1.5 text-[0.72rem] font-semibold transition-colors ${
                    view === v ? "bg-ink text-cream" : "text-cocoa hover:text-accent"
                  }`}
                >
                  {v === "ic" ? "İçeriden" : v === "perspektif" ? "3D" : "Üstten"}
                </button>
              ))}
            </div>
            )}
            {items.length > 0 && !renderActive && mode === "olcu" && (
              <button
                type="button"
                className="btn btn-sm btn-accent shadow-lg"
                onClick={onAiRender}
                disabled={ai.status === "loading"}
                title="Yerleşimi koruyarak fotoğraf gerçekliğinde görsel üretir"
              >
                <Sparkle width={15} height={15} />
                {ai.status === "loading" ? "Hazırlanıyor…" : "Yapay Zekâ Fotoğrafı"}
              </button>
            )}
            {canShoot && !renderActive && (
              <button
                type="button"
                className="btn btn-sm btn-accent"
                title="Işığı fiziksel olarak hesaplayıp fotoğraf kalitesinde görüntü üretir"
                onClick={() => {
                  st().select(null);
                  st().setRenderActive(true);
                }}
              >
                <Camera width={15} height={15} />
                Işık Hesapla
              </button>
            )}
            </div>
          )}

          {renderActive && renderSamples === 0 && (
            <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-ink/25">
              <div className="flex items-center gap-4 rounded-3xl bg-ink/90 px-6 py-5 text-cream shadow-2xl">
                <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#d4ab6c]/30 border-t-[#d4ab6c]" />
                <div>
                  <p className="text-sm font-semibold">Fotoğraf hazırlanıyor</p>
                  <p className="mt-0.5 text-[0.72rem] text-cream/60">Işık hesabı birkaç saniye içinde başlar.</p>
                </div>
              </div>
            </div>
          )}

          {renderActive && (
            <div className="absolute left-4 top-16 z-10 flex items-center gap-3 rounded-full bg-ink/90 py-1.5 pl-4 pr-1.5 text-cream shadow-xl backdrop-blur">
              <div className="w-36">
                <p className="flex justify-between text-[0.68rem] font-semibold">
                  <span>
                    {renderSamples >= PT_TARGET_SAMPLES ? "Fotoğraf hazır" : renderSamples === 0 ? "Hazırlanıyor…" : "Işık hesaplanıyor"}
                  </span>
                  <span className="tabular-nums text-cream/60">%{Math.min(100, Math.round((renderSamples / PT_TARGET_SAMPLES) * 100))}</span>
                </p>
                <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-cream/15">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#f3dfb1] via-[#d4ab6c] to-[#a87b42] transition-[width] duration-300"
                    style={{ width: `${Math.min(100, (renderSamples / PT_TARGET_SAMPLES) * 100)}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-accent !h-9 !px-3.5"
                onClick={onImage}
                disabled={busy !== null || renderSamples < 40}
                title="Fotoğrafı indir"
              >
                <Download width={15} height={15} />
                <span className="hidden sm:inline">İndir</span>
              </button>
            </div>
          )}

          {mode === "tarama" && !scanUrl && (
            <div className="absolute inset-0 grid place-items-center">
              <div className="mx-5 max-w-md rounded-[1.75rem] border border-dashed border-ink/30 bg-cream/85 p-8 text-center backdrop-blur">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-ink text-cream">
                  <Scan width={22} height={22} />
                </span>
                <p className="display mt-5 text-3xl">Evinizin 3D taraması</p>
                <p className="mt-2 text-sm leading-relaxed text-clay">
                  Telefonunuzla taradığınız odayı (.glb) yükleyin; mobilyaları içine yerleştirin.
                </p>
                <FileButton accept=".glb,.gltf,model/gltf-binary" onFile={onScan} className="btn btn-accent mt-6">
                  <Upload /> 3D Tarama Yükle
                </FileButton>
              </div>
            </div>
          )}

          {/* seçili mobilya araç çubuğu */}
          {mode !== "ar" && selected && selectedProduct && (
            <div className="absolute bottom-4 left-1/2 flex w-max max-w-[94%] -translate-x-1/2 items-center gap-1 rounded-full bg-ink p-1.5 pl-4 text-cream shadow-2xl shadow-ink/30">
              <span className="mr-2 hidden max-w-36 truncate text-xs font-semibold sm:block">{selectedProduct.name}</span>
              <ToolBtn label="Sola 15° döndür" onClick={() => st().rotateItem(selected.id, 15 * DEG, selectedProduct)}>
                <Rotate style={{ transform: "scaleX(-1)" }} />
              </ToolBtn>
              <ToolBtn label="Sağa 15° döndür" onClick={() => st().rotateItem(selected.id, -15 * DEG, selectedProduct)}>
                <Rotate />
              </ToolBtn>
              <button
                type="button"
                className="h-10 rounded-full px-3 text-xs font-bold hover:bg-cream/15"
                onClick={() => st().rotateItem(selected.id, 90 * DEG, selectedProduct)}
              >
                90°
              </button>
              <span className="mx-1 h-6 w-px bg-cream/20" />
              <ToolBtn label="5 cm indir" onClick={() => st().liftItem(selected.id, -0.05, selectedProduct)}>
                <ArrowDown />
              </ToolBtn>
              <span className="min-w-[4.2rem] text-center text-[0.68rem] font-semibold leading-tight tabular-nums text-cream/80" title="Yerden yükseklik">
                Yerden
                <br />
                {Math.round((selected.y ?? 0) * 100)} cm
              </span>
              <ToolBtn label="5 cm yükselt" onClick={() => st().liftItem(selected.id, 0.05, selectedProduct)}>
                <ArrowDown style={{ transform: "rotate(180deg)" }} />
              </ToolBtn>
              <span className="mx-1 h-6 w-px bg-cream/20" />
              <ToolBtn label="Çoğalt" onClick={() => st().duplicateItem(selected.id, selectedProduct)}>
                <Copy />
              </ToolBtn>
              <ToolBtn label="Kaldır" onClick={() => st().removeItem(selected.id)}>
                <Trash />
              </ToolBtn>
            </div>
          )}

          {mode !== "ar" && !selected && items.length === 0 && (mode === "olcu" || photoUrl || scanUrl) && (
            <div className="pointer-events-none absolute bottom-5 left-1/2 w-max max-w-[90%] -translate-x-1/2 rounded-full bg-ink px-5 py-3 text-center text-xs font-semibold text-cream shadow-xl">
              Başlamak için listeden bir mobilya ekleyin
            </div>
          )}

          {ai.status !== "idle" && (
            <div className="absolute inset-0 z-30 grid place-items-center bg-ink/70 p-4 backdrop-blur-sm">
              <div className="w-full max-w-3xl overflow-hidden rounded-[1.75rem] bg-cream shadow-2xl">
                <div className="relative bg-ink">
                  {ai.status === "done" && ai.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={ai.image} alt="Yapay zekâ ile üretilen oda fotoğrafı" className="max-h-[62vh] w-full object-contain" />
                  ) : ai.before ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={ai.before} alt="" className="max-h-[62vh] w-full object-contain opacity-60 blur-[2px]" />
                  ) : (
                    <div className="h-64" />
                  )}
                  {ai.status === "loading" && (
                    <div className="absolute inset-0 grid place-items-center">
                      <div className="flex items-center gap-3 rounded-2xl bg-ink/85 px-5 py-4 text-cream">
                        <span className="h-7 w-7 animate-spin rounded-full border-2 border-[#d4ab6c]/30 border-t-[#d4ab6c]" />
                        <div>
                          <p className="text-sm font-semibold">Yapay zekâ fotoğrafınızı hazırlıyor</p>
                          <p className="text-[0.72rem] text-cream/60">Genellikle 15-40 saniye sürer.</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 p-4">
                  {ai.status === "error" && <p className="mr-auto text-sm font-medium text-accent-deep">{ai.error}</p>}
                  {ai.status === "done" && (
                    <p className="mr-auto max-w-sm text-[0.7rem] leading-relaxed text-clay">
                      Yapay zekâ ile üretilmiş temsilî görseldir; ölçüler ve yerleşim tasarımınızdan alınır, küçük farklar olabilir.
                    </p>
                  )}
                  {ai.status === "done" && ai.image && (
                    <a className="btn btn-sm btn-ghost" href={ai.image} download={`velora-${(activeRoomName ?? "odam").toLocaleLowerCase("tr").replace(/\s+/g, "-")}.png`}>
                      <Download width={15} height={15} /> İndir
                    </a>
                  )}
                  {ai.status !== "loading" && items.length > 0 && (
                    <button type="button" className="btn btn-sm btn-accent" onClick={onQuote}>
                      Odadakileri Satın Al <ArrowRight width={15} height={15} />
                    </button>
                  )}
                  {ai.status === "error" && (
                    <button type="button" className="btn btn-sm btn-primary" onClick={onAiRender}>
                      Tekrar Dene
                    </button>
                  )}
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAi({ status: "idle" })} disabled={ai.status === "loading"}>
                    Kapat
                  </button>
                </div>
              </div>
            </div>
          )}

          {toast && (
            <div role="status" className="absolute left-1/2 top-16 z-20 w-max max-w-[92%] -translate-x-1/2 rounded-2xl bg-ink px-5 py-3 text-center text-xs font-semibold leading-relaxed text-cream shadow-xl">
              {toast}
            </div>
          )}
        </div>
      </div>

      {/* ───────────── Panel ───────────── */}
      <aside className="order-2 w-full shrink-0 border-ink/10 bg-cream lg:order-1 lg:w-[400px] lg:overflow-y-auto lg:border-r">
        <div className="border-b border-ink/10 px-5 py-6 md:px-6">
          <p className="eyebrow">Evinde Dene</p>
          <h1 className="display mt-2 text-4xl">Oda Stüdyosu</h1>
        </div>

        <Section step="01" title="Odanız">
          <div className="grid grid-cols-4 gap-1 rounded-2xl bg-sand p-1">
            {modeTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => st().setMode(t.id, catalog)}
                aria-pressed={mode === t.id}
                className={`flex flex-col items-center gap-1.5 rounded-xl px-1 py-3 text-[0.68rem] font-semibold transition-colors ${
                  mode === t.id ? "bg-ink text-cream shadow" : "text-cocoa hover:bg-cream"
                }`}
              >
                <t.icon width={17} height={17} />
                {t.label}
              </button>
            ))}
          </div>

          {mode === "olcu" && (
            <div className="mt-6 space-y-4">
              <Slider label="Genişlik" value={room.width} min={ROOM_LIMITS.width[0]} max={ROOM_LIMITS.width[1]} step={0.05} format={m} onChange={(v) => st().setRoom({ width: v }, catalog)} />
              <Slider label="Derinlik" value={room.depth} min={ROOM_LIMITS.depth[0]} max={ROOM_LIMITS.depth[1]} step={0.05} format={m} onChange={(v) => st().setRoom({ depth: v }, catalog)} />
              <Slider label="Tavan yüksekliği" value={room.height} min={ROOM_LIMITS.height[0]} max={ROOM_LIMITS.height[1]} step={0.05} format={m} onChange={(v) => st().setRoom({ height: v }, catalog)} />
              <div>
                <p className="text-xs font-semibold">Duvar rengi</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {wallOptions.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Duvar rengi ${c}`}
                      onClick={() => st().setRoom({ wall: c }, catalog)}
                      className={`h-9 w-9 rounded-full border border-ink/15 transition-transform hover:scale-110 ${
                        room.wall === c ? "ring-2 ring-accent ring-offset-2 ring-offset-cream" : ""
                      }`}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold">Zemin</p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {floorOptions.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => st().setRoom({ floor: f.id }, catalog)}
                      className={`flex items-center gap-2.5 rounded-xl border p-2 text-left text-xs font-medium transition-colors ${
                        room.floor === f.id ? "border-ink bg-ink text-cream" : "border-ink/15 hover:border-ink/50"
                      }`}
                    >
                      <span className="h-6 w-6 shrink-0 rounded-md border border-black/10 bg-cover bg-center" style={{ backgroundImage: `url(${f.swatch})` }} />
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {mode === "tarama" && (
            <div className="mt-6 space-y-4">
              <FileButton accept=".glb,.gltf,model/gltf-binary" onFile={onScan}>
                <Upload /> {scanUrl ? "Başka Tarama Yükle" : "3D Tarama Yükle (.glb)"}
              </FileButton>
              {scanError && <p className="rounded-xl bg-accent/10 px-3 py-2.5 text-xs font-medium text-accent-deep">{scanError}</p>}
              {scanUrl && (
                <>
                  <p className="truncate rounded-xl bg-sand px-3 py-2.5 text-xs text-cocoa">
                    <span className="font-semibold">{scanName}</span>
                    {scanSize && (
                      <span className="mt-0.5 block text-clay">
                        Tarama boyutu: {m(scanSize[0] * scan.scale)} × {m(scanSize[2] * scan.scale)} · yükseklik {m(scanSize[1] * scan.scale)}
                      </span>
                    )}
                  </p>
                  <Slider label="Ölçek" value={scan.scale} min={0.2} max={3} step={0.01} format={(v) => `%${Math.round(v * 100)}`} onChange={(v) => st().setScan({ scale: v })} />
                  <Slider label="Taramayı döndür" value={Math.round(scan.rot / DEG)} min={-180} max={180} step={1} format={(v) => `${v}°`} onChange={(v) => st().setScan({ rot: v * DEG })} />
                  <Slider label="Zemin seviyesi" value={scan.lift} min={-0.5} max={0.5} step={0.005} format={(v) => `${Math.round(v * 100)} cm`} onChange={(v) => st().setScan({ lift: v })} />
                  <p className="text-[0.7rem] leading-relaxed text-clay">
                    Boyutlar odanızla uyuşmuyorsa ölçeği düzeltin; mobilyalar her zaman gerçek ölçüsündedir.
                  </p>
                </>
              )}
              <details className="group rounded-xl border border-ink/12 px-4 py-3 text-xs">
                <summary className="cursor-pointer list-none font-semibold marker:hidden">
                  Odamı nasıl 3D tararım? <span className="float-right transition-transform group-open:rotate-45">+</span>
                </summary>
                <ol className="mt-3 list-decimal space-y-2 pl-4 leading-relaxed text-cocoa/80">
                  <li>Telefonunuzda bir 3D tarama uygulaması açın (ör. Polycam, Scaniverse). LiDAR’lı cihazlar en iyi sonucu verir.</li>
                  <li>Odanın içinde yavaşça dolaşarak zemin ve duvarları tarayın.</li>
                  <li>Taramayı <strong>GLB</strong> olarak dışa aktarın ve buraya yükleyin.</li>
                </ol>
                <p className="mt-3 text-clay">Dosyanız yalnızca tarayıcınızda açılır; sunucuya yüklenmez.</p>
              </details>
            </div>
          )}

          {(mode === "foto" || (mode === "olcu" && activeRoomId)) && (
            <div className="mt-6">
              <MyRoom catalog={catalog} notify={notify} />
            </div>
          )}
          {mode === "foto" && (
            <div className="mt-5 space-y-4">
              {photoUrl && (
                <details className="group rounded-xl border border-ink/12 px-4 py-3 text-xs" open={!activeRoomId}>
                  <summary className="cursor-pointer list-none font-semibold marker:hidden">
                    Perspektif ince ayarı <span className="float-right transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <div className="mt-4 space-y-4">
                  <p className="rounded-xl bg-sand px-3 py-2.5 text-[0.72rem] leading-relaxed text-cocoa">
                    {activeRoomId
                      ? "Yapay zekâ kamerayı tahmin etti. Altın ızgara zemininize tam oturmuyorsa aşağıdaki ayarlarla düzeltin."
                      : <>Altın rengi ızgara zemininizin üzerine <strong>yatana kadar</strong> aşağıdaki üç ayarı değiştirin; ardından mobilyayı sürükleyin.</>}
                  </p>
                  <Slider label="Kamera yüksekliği" value={photo.camHeight} min={0.5} max={2.4} step={0.01} format={m} onChange={(v) => st().setPhoto({ camHeight: v })} />
                  <Slider label="Kamera eğimi" value={photo.pitch} min={-45} max={15} step={0.5} format={(v) => `${v.toFixed(1).replace(".", ",")}°`} onChange={(v) => st().setPhoto({ pitch: v })} />
                  <Slider label="Görüş açısı" value={photo.fov} min={25} max={95} step={0.5} format={(v) => `${Math.round(v)}°`} onChange={(v) => st().setPhoto({ fov: v })} />
                  <label className="flex cursor-pointer items-center justify-between text-xs font-semibold">
                    Zemin ızgarasını göster
                    <input type="checkbox" className="h-4 w-4 accent-[#9a6c38]" checked={photo.grid} onChange={(e) => st().setPhoto({ grid: e.target.checked })} />
                  </label>
                  </div>
                </details>
              )}
            </div>
          )}

          {mode === "ar" && arProduct && (
            <div className="mt-6 space-y-4">
              <p className="text-xs leading-relaxed text-cocoa/85">
                Telefonunuzda <strong>“Odanda Gör (AR)”</strong> düğmesine dokunun, kamerayı {arProduct.mount === "wall" ? "duvara" : "zemine"} tutun; {arProduct.name} gerçek
                ölçüsüyle ({arProduct.width_cm} × {arProduct.height_cm} × {arProduct.depth_cm} cm) odanıza yerleşir.
              </p>
              <div className="mb-1 space-y-3">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`${usable.length} ürün içinde ara…`}
                aria-label="Ürün ara"
                className="field !h-11 text-sm"
              />
              <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
                {[null, ...categories].map((c) => (
                  <button
                    key={c ?? "tumu"}
                    type="button"
                    onClick={() => setCat(c)}
                    aria-pressed={cat === c}
                    className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-[0.7rem] font-semibold transition-colors ${
                      cat === c ? "border-ink bg-ink text-cream" : "border-ink/15 text-cocoa hover:border-ink/50"
                    }`}
                  >
                    {c ?? "Tümü"}
                  </button>
                ))}
              </div>
            </div>
              <div className="grid max-h-[44vh] grid-cols-2 gap-2 overflow-y-auto pr-1">
                {listed.map((p) => (
                  <button
                    key={p.slug}
                    type="button"
                    onClick={() => st().setArSlug(p.slug)}
                    className={`flex items-center gap-2 rounded-xl border p-1.5 text-left text-[0.72rem] font-semibold leading-tight transition-colors ${
                      arProduct.slug === p.slug ? "border-ink bg-ink text-cream" : "border-ink/15 hover:border-ink/50"
                    }`}
                  >
                    <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-sand">
                      <Image src={p.image_url} alt="" fill sizes="40px" className="object-cover" />
                    </span>
                    {p.name}
                  </button>
                ))}
              </div>
              {qr && (
                <div className="hidden items-center gap-4 rounded-2xl bg-sand p-4 lg:flex">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qr} alt="Bu ürünü telefonda açmak için karekod" className="h-28 w-28 rounded-lg" />
                  <p className="text-xs leading-relaxed text-cocoa">
                    <strong className="block text-sm">Telefonunuzla okutun</strong>
                    Karekod bu ürünü telefonunuzda açar; AR oradan başlar.
                  </p>
                </div>
              )}
            </div>
          )}
        </Section>

        {mode !== "ar" && (
          <Section step="02" title="Mobilyalar">
            <div className="mb-4 space-y-3">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`${usable.length} ürün içinde ara…`}
                aria-label="Ürün ara"
                className="field !h-11 text-sm"
              />
              <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
                {[null, ...categories].map((c) => (
                  <button
                    key={c ?? "tumu"}
                    type="button"
                    onClick={() => setCat(c)}
                    aria-pressed={cat === c}
                    className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-[0.7rem] font-semibold transition-colors ${
                      cat === c ? "border-ink bg-ink text-cream" : "border-ink/15 text-cocoa hover:border-ink/50"
                    }`}
                  >
                    {c ?? "Tümü"}
                  </button>
                ))}
              </div>
            </div>
            <ul className="max-h-[52vh] space-y-2 overflow-y-auto pr-1 lg:max-h-none lg:overflow-visible">
              {listed.length === 0 && <li className="py-6 text-center text-xs text-clay">Aramanızla eşleşen ürün yok.</li>}
              {listed.map((p) => {
                const n = items.filter((i) => i.slug === p.slug).length;
                return (
                  <li key={p.slug} className="flex items-center gap-3 rounded-2xl border border-ink/10 p-2 transition-colors hover:border-ink/30">
                    <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-sand">
                      <Image src={p.image_url} alt="" fill sizes="56px" className="object-cover" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{p.name}</p>
                      <p className="text-[0.7rem] tabular-nums text-clay">
                        {p.code} · {p.width_cm} × {p.height_cm} × {p.depth_cm} cm
                      </p>
                    </div>
                    {n > 0 && (
                      <span className="grid h-6 min-w-6 place-items-center rounded-full bg-accent px-1.5 text-[0.68rem] font-bold text-white">{n}</span>
                    )}
                    <button
                      type="button"
                      aria-label={`${p.name} ekle`}
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-cream transition-colors hover:bg-accent"
                      onClick={() => st().addItem(p, catalog)}
                    >
                      <Plus />
                    </button>
                  </li>
                );
              })}
            </ul>
            {items.length > 0 && (
              <button type="button" className="mt-4 text-xs font-semibold text-clay underline underline-offset-4 hover:text-accent" onClick={() => st().clearItems()}>
                Odayı boşalt ({items.length} parça)
              </button>
            )}
          </Section>
        )}

        <Section step={mode === "ar" ? "02" : "03"} title="Kaydet ve Satın Al">
          <div className="space-y-2.5">
            {mode !== "ar" && (
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" className="btn btn-sm btn-ghost" onClick={onShare} disabled={busy !== null || !supabase} title={supabase ? undefined : "Kaydetme, veritabanı bağlandığında açılır"}>
                  <Share /> {busy === "save" ? "Kaydediliyor…" : "Kaydet & Paylaş"}
                </button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={onImage} disabled={busy !== null}>
                  <Download /> {busy === "image" ? "Hazırlanıyor…" : "Görseli İndir"}
                </button>
              </div>
            )}
            {shareUrl && (
              <div className="flex items-center gap-2 rounded-xl bg-sand p-2 pl-3">
                <Check width={14} height={14} className="shrink-0 text-accent" />
                <input readOnly value={shareUrl} className="min-w-0 flex-1 bg-transparent text-[0.7rem] text-cocoa outline-none" onFocus={(e) => e.currentTarget.select()} />
                <button type="button" className="rounded-lg bg-ink px-3 py-1.5 text-[0.68rem] font-bold text-cream" onClick={() => navigator.clipboard.writeText(shareUrl).then(() => notify("Bağlantı kopyalandı."))}>
                  Kopyala
                </button>
              </div>
            )}
            <button type="button" className="btn btn-accent w-full" onClick={onQuote} disabled={busy !== null}>
              {busy === "quote" ? "Hazırlanıyor…" : items.length ? "Odadakileri Satın Al" : "Sepetim İste"}
              <ArrowRight />
            </button>
            {selectedProduct && mode !== "ar" && (
              <Link href={`/urun/${selectedProduct.slug}`} className="flex items-center justify-center gap-2 pt-2 text-xs font-semibold text-clay hover:text-accent">
                <Eye width={15} height={15} /> {selectedProduct.name} ürün sayfası
              </Link>
            )}
            {mode !== "ar" && (
              <button type="button" className="flex w-full items-center justify-center gap-2 pt-1 text-xs font-semibold text-clay hover:text-accent" onClick={() => st().setMode("ar", catalog)}>
                <Cube width={15} height={15} /> Telefonla canlı AR’da gör
              </button>
            )}
          </div>
        </Section>
      </aside>
    </div>
  );
}

function ToolBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid h-10 w-10 place-items-center rounded-full hover:bg-cream/15">
      {children}
    </button>
  );
}
