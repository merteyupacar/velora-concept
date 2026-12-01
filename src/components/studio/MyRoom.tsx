"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { deleteRoom, fitToSize, listRooms, saveRoom, toJpegDataUrl, type RoomAnalysis, type SavedRoom } from "@/lib/rooms";
import { Camera, Check, Sparkle, Trash, Upload } from "@/components/icons";
import { useStudio, type Room, type StudioProduct } from "./store";

const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);

const m = (v: number) => `${v.toFixed(1).replace(".", ",")} m`;

/** Diğer bileşenlerin "oda fotoğrafı seç" penceresini açabilmesi için */
export const PICK_ROOM_EVENT = "velora:oda-sec";

type Step = { kind: "idle" } | { kind: "naming"; file: Blob; preview: string } | { kind: "analyzing"; preview: string; name: string };

export function MyRoom({ catalog, notify }: { catalog: Map<string, StudioProduct>; notify: (m: string) => void }) {
  const activeRoomId = useStudio((s) => s.activeRoomId);
  const activeRoomName = useStudio((s) => s.activeRoomName);
  const mode = useStudio((s) => s.mode);
  const room = useStudio((s) => s.room);
  const st = useStudio.getState;

  const [rooms, setRooms] = useState<SavedRoom[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [name, setName] = useState("Oturma odam");
  const [temizlik, setTemizlik] = useState<null | "resim" | "esya">(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const current = useRef<SavedRoom | null>(null);

  const refresh = useCallback(async () => {
    const list = await listRooms();
    setRooms(list);
    setThumbs((old) => {
      Object.values(old).forEach((u) => URL.revokeObjectURL(u));
      return Object.fromEntries(list.map((r) => [r.id, URL.createObjectURL(r.photo)]));
    });
  }, []);

  useEffect(() => {
    let alive = true;
    listRooms().then((list) => {
      if (!alive) return;
      setRooms(list);
      setThumbs(Object.fromEntries(list.map((r) => [r.id, URL.createObjectURL(r.photo)])));
    });
    const open = () => fileRef.current?.click();
    window.addEventListener(PICK_ROOM_EVENT, open);
    return () => {
      alive = false;
      window.removeEventListener(PICK_ROOM_EVENT, open);
    };
  }, []);

  // etkin odadaki değişiklikleri (yerleşim, ölçü, kamera) bu tarayıcıya otomatik kaydet
  useEffect(() => {
    let t: number | undefined;
    const unsub = useStudio.subscribe((s, p) => {
      if (!s.activeRoomId || !current.current || current.current.id !== s.activeRoomId) return;
      if (s.items === p.items && s.room === p.room && s.photo === p.photo) return;
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        const c = current.current;
        if (!c) return;
        const next: SavedRoom = {
          ...c,
          room: s.room,
          photoCam: { fov: s.photo.fov, camHeight: s.photo.camHeight, pitch: s.photo.pitch },
          items: s.items.map(({ id: _id, ...rest }) => {
            void _id;
            return rest;
          }),
          updatedAt: Date.now(),
        };
        current.current = next;
        saveRoom(next).catch(() => {});
        setRooms((list) => list.map((r) => (r.id === next.id ? next : r)));
      }, 700);
    });
    return () => {
      unsub();
      window.clearTimeout(t);
    };
  }, []);

  const openRoom = useCallback(
    (r: SavedRoom) => {
      current.current = r;
      const s = st();
      s.setActiveRoom(r.id, r.name);
      s.loadPhoto(URL.createObjectURL(r.photo), r.photoAspect);
      s.applyRoom({ room: r.room, photo: r.photoCam, items: r.items.filter((i) => catalog.has(i.slug)) });
      s.setMode("foto", catalog);
    },
    [catalog, st],
  );

  const onFile = (f: File) => {
    if (!f.type.startsWith("image/")) return notify("Lütfen bir fotoğraf seçin.");
    setStep({ kind: "naming", file: f, preview: URL.createObjectURL(f) });
  };

  async function createRoom() {
    if (step.kind !== "naming") return;
    const roomName = name.trim() || "Odam";
    const { file, preview } = step;
    setStep({ kind: "analyzing", preview, name: roomName });

    // saklama ve analiz için küçültülmüş kopya
    const dataUrl = await toJpegDataUrl(file, 1600, 0.86);
    const photo = await (await fetch(dataUrl)).blob();
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const aspect = img.naturalWidth / img.naturalHeight;

    // Oda açılır açılmaz mevcut eşyalar yapay zekâyla silinir (ölçümle aynı anda çalışır).
    const bosOda: Promise<Blob | null> = (async () => {
      try {
        const r = await fetch("/api/oda-temizle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: await toJpegDataUrl(photo, 1536, 0.88), tur: "esya" }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.image) return null;
        return await fitToSize(j.image, img.naturalWidth, img.naturalHeight);
      } catch {
        return null;
      }
    })();

    let analysis: RoomAnalysis | null = null;
    try {
      const small = await toJpegDataUrl(file, 1024, 0.82);
      const r = await fetch("/api/oda-analiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: small }),
      });
      const j = await r.json();
      if (r.ok && j.is_room !== false) analysis = j as RoomAnalysis;
      else if (r.ok) notify("Bu fotoğrafta bir oda göremedik; varsayılan ölçüler kullanıldı.");
      else
        notify(
          j.code === "ai_unavailable"
            ? "Otomatik ölçüm şu an kapalı. Odanız açıldı; “3D Odam” görünümünde en, derinlik ve tavan yüksekliğini girin."
            : (j.error ?? "Oda analiz edilemedi; varsayılan ölçüler kullanıldı."),
        );
    } catch {
      notify("Oda analiz edilemedi; varsayılan ölçüler kullanıldı. Ölçüleri panelden düzeltebilirsiniz.");
    }

    const s = st();
    const roomParams: Room = analysis
      ? {
          width: analysis.width_m,
          depth: analysis.depth_m,
          height: analysis.height_m,
          wall: analysis.wall_color_hex,
          floor: analysis.floor,
        }
      : { ...s.room };
    const bos = await bosOda;
    const saved: SavedRoom = {
      id: uid(),
      name: roomName,
      photo: bos ?? photo,
      originalPhoto: bos ? photo : undefined,
      photoAspect: aspect,
      analysis,
      room: roomParams,
      photoCam: analysis
        ? { fov: analysis.camera_fov_deg, camHeight: analysis.camera_height_m, pitch: analysis.camera_pitch_deg }
        : { fov: aspect >= 1 ? 52 : 68, camHeight: 1.45, pitch: -6 },
      items: [],
      updatedAt: Date.now(),
    };
    await saveRoom(saved).catch(() => {});
    URL.revokeObjectURL(preview);
    setStep({ kind: "idle" });
    openRoom(saved);
    refresh();
    if (bos) notify(`“${roomName}” hazır: eşyalarınız silindi, oda boş. Mobilyalarımızı yerleştirebilirsiniz.`);
    else if (analysis) notify(`“${roomName}” hazır: ${analysis.summary}`);
  }

  /** Etkin odanın fotoğrafını değiştirir; kamera ayarları ve yerleşim korunur. */
  async function fotografiDegistir(photo: Blob, originalPhoto: Blob | undefined) {
    const c = current.current;
    if (!c) return;
    const next: SavedRoom = { ...c, photo, originalPhoto, updatedAt: Date.now() };
    current.current = next;
    await saveRoom(next).catch(() => {});
    const s = st();
    const cam = { fov: s.photo.fov, camHeight: s.photo.camHeight, pitch: s.photo.pitch };
    s.loadPhoto(URL.createObjectURL(photo), next.photoAspect);
    s.setPhoto(cam);
    refresh();
  }

  async function odayiBosalt(tur: "resim" | "esya") {
    const c = current.current;
    if (!c || temizlik) return;
    setTemizlik(tur);
    try {
      const kaynak = await toJpegDataUrl(c.photo, 1536, 0.88);
      const r = await fetch("/api/oda-temizle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: kaynak, tur }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.image) {
        notify(j.code === "ai_unavailable" ? "Yapay zekâ düzenleme şu an kapalı." : (j.error ?? "Fotoğraf düzenlenemedi, lütfen tekrar deneyin."));
        return;
      }
      const ref = new Image();
      const refUrl = URL.createObjectURL(c.photo);
      ref.src = refUrl;
      await ref.decode();
      URL.revokeObjectURL(refUrl);
      const yeni = await fitToSize(j.image, ref.naturalWidth, ref.naturalHeight);
      await fotografiDegistir(yeni, c.originalPhoto ?? c.photo);
      notify(tur === "resim" ? "Duvardaki resimler kaldırıldı." : "Odanız boşaltıldı; mobilyalarımızı yerleştirebilirsiniz.");
    } catch {
      notify("Fotoğraf düzenlenemedi, lütfen tekrar deneyin.");
    } finally {
      setTemizlik(null);
    }
  }

  async function orijinaleDon() {
    const c = current.current;
    if (!c?.originalPhoto) return;
    await fotografiDegistir(c.originalPhoto, undefined);
    notify("Özgün fotoğrafınıza dönüldü.");
  }

  const aktif = rooms.find((r) => r.id === activeRoomId);

  async function removeRoom(id: string) {
    await deleteRoom(id).catch(() => {});
    if (activeRoomId === id) {
      current.current = null;
      st().setActiveRoom(null);
    }
    refresh();
  }

  const inputs = (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
      <input
        ref={camRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </>
  );

  return (
    <div className="space-y-4">
      {inputs}

      {step.kind === "naming" && (
        <div className="rounded-2xl border border-ink/12 bg-sand/60 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={step.preview} alt="" className="h-36 w-full rounded-xl object-cover" />
          <label className="mt-3 block">
            <span className="mb-1.5 block text-xs font-semibold">Odanıza bir ad verin</span>
            <input className="field !h-11 text-sm" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {["Oturma odam", "Yatak odam", "Salon", "Çalışma odam", "Antre"].map((n) => (
              <button key={n} type="button" onClick={() => setName(n)} className="rounded-full border border-ink/15 px-2.5 py-1 text-[0.68rem] font-semibold hover:border-ink/50">
                {n}
              </button>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-sm btn-accent flex-1" onClick={createRoom}>
              <Check width={15} height={15} /> Odamı Oluştur
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => {
                URL.revokeObjectURL(step.preview);
                setStep({ kind: "idle" });
              }}
            >
              Vazgeç
            </button>
          </div>
          <p className="mt-2.5 text-[0.66rem] leading-relaxed text-clay">
            Ölçüleri tahmin etmek için fotoğrafınız yapay zekâ servisine (Google Gemini, Vercel AI Gateway üzerinden) gönderilir. Fotoğraf
            sunucularımızda saklanmaz; odanız yalnızca bu tarayıcıda kayıtlı kalır.
          </p>
        </div>
      )}

      {step.kind === "analyzing" && (
        <div className="flex items-center gap-3 rounded-2xl bg-ink p-3 text-cream">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={step.preview} alt="" className="h-14 w-14 rounded-xl object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{step.name}</p>
            <p className="text-[0.7rem] text-cream/60">Yapay zekâ odanızı ölçüyor ve eşyaları siliyor… (10-20 sn)</p>
          </div>
          <span className="h-6 w-6 shrink-0 animate-spin rounded-full border-2 border-[#d4ab6c]/30 border-t-[#d4ab6c]" />
        </div>
      )}

      {step.kind === "idle" && activeRoomId && (
        <div className="rounded-2xl border border-[#cfa66a]/50 bg-sand/60 p-3">
          <p className="text-[0.66rem] font-bold uppercase tracking-[0.16em] text-accent">Odam</p>
          <p className="display mt-0.5 text-2xl">{activeRoomName}</p>
          <p className="text-[0.7rem] tabular-nums text-clay">
            {m(room.width)} × {m(room.depth)} · tavan {m(room.height)}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-cream p-1">
            {(
              [
                ["foto", "Fotoğrafımda"],
                ["olcu", "3D Odam"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => st().setMode(k, catalog)}
                className={`rounded-lg py-2 text-[0.72rem] font-semibold transition-colors ${mode === k ? "bg-ink text-cream" : "text-cocoa hover:text-accent"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mt-3 rounded-xl border border-ink/10 bg-cream p-2.5">
            <p className="flex items-center gap-1.5 text-[0.72rem] font-semibold">
              <Sparkle width={13} height={13} className="text-accent" /> Yapay zekâ ile odanızı boşaltın
            </p>
            <p className="mt-0.5 text-[0.64rem] leading-relaxed text-clay">Odanız açılırken eşyalar kendiliğinden silinir. Sonucu beğenmezseniz tekrar deneyin ya da özgün fotoğrafa dönün.</p>
            {temizlik ? (
              <div className="mt-2 flex items-center gap-2 rounded-lg bg-ink px-3 py-2.5 text-[0.7rem] text-cream">
                <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#d4ab6c]/30 border-t-[#d4ab6c]" />
                {temizlik === "resim" ? "Duvardaki resimler siliniyor…" : "Odanız boşaltılıyor…"} (10-20 sn)
              </div>
            ) : (
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <button type="button" onClick={() => odayiBosalt("resim")} className="rounded-lg border border-ink/15 bg-white px-2 py-2 text-[0.68rem] font-semibold transition-colors hover:border-accent hover:text-accent">
                  Duvar resimlerini sil
                </button>
                <button type="button" onClick={() => odayiBosalt("esya")} className="rounded-lg border border-ink/15 bg-white px-2 py-2 text-[0.68rem] font-semibold transition-colors hover:border-accent hover:text-accent">
                  Tüm eşyaları sil
                </button>
              </div>
            )}
            {aktif?.originalPhoto && !temizlik && (
              <button type="button" onClick={orijinaleDon} className="mt-1.5 w-full text-center text-[0.66rem] font-semibold text-clay underline underline-offset-2 hover:text-accent">
                Özgün fotoğrafa dön
              </button>
            )}
          </div>
          <p className="mt-2 text-[0.66rem] leading-relaxed text-clay">
            İki görünüm aynı odadır: fotoğrafta yerleştirdiğiniz mobilya 3D odanızda da aynı yerde durur. Ölçüler yapay zekâ tahminidir; gerekirse
            “3D Odam” görünümündeki kaydırıcılarla düzeltin.
          </p>
        </div>
      )}

      {step.kind === "idle" && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-sm btn-primary" onClick={() => camRef.current?.click()}>
            <Camera width={15} height={15} /> Odanı Çek
          </button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => fileRef.current?.click()}>
            <Upload width={15} height={15} /> Fotoğraf Yükle
          </button>
        </div>
      )}

      {rooms.length > 0 && (
        <div>
          <p className="text-xs font-semibold">Odalarım</p>
          <ul className="mt-2 space-y-1.5">
            {rooms.map((r) => (
              <li key={r.id} className={`flex items-center gap-2.5 rounded-xl border p-1.5 ${r.id === activeRoomId ? "border-ink" : "border-ink/12"}`}>
                <button type="button" className="flex min-w-0 flex-1 items-center gap-2.5 text-left" onClick={() => openRoom(r)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {thumbs[r.id] && <img src={thumbs[r.id]} alt="" className="h-10 w-12 shrink-0 rounded-lg object-cover" />}
                  <span className="min-w-0">
                    <span className="block truncate text-[0.8rem] font-semibold">{r.name}</span>
                    <span className="block text-[0.66rem] text-clay">
                      {r.items.length} parça · {m(r.room.width)} × {m(r.room.depth)}
                    </span>
                  </span>
                </button>
                <button type="button" aria-label={`${r.name} odasını sil`} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-clay hover:bg-ink/5 hover:text-accent" onClick={() => removeRoom(r.id)}>
                  <Trash width={14} height={14} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
