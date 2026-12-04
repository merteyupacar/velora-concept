"use client";

/**
 * "Odalarım": müşterinin kendi oda fotoğrafları ve tasarımları.
 * Yalnızca bu tarayıcıda (IndexedDB) saklanır; sunucuya kaydedilmez.
 */
import type { PlacedItem, Room } from "@/components/studio/store";

export type RoomAnalysis = {
  room_type: string;
  width_m: number;
  depth_m: number;
  height_m: number;
  wall_color_hex: string;
  floor: Room["floor"];
  camera_height_m: number;
  camera_pitch_deg: number;
  camera_fov_deg: number;
  summary: string;
};

export type SavedRoom = {
  id: string;
  name: string;
  photo: Blob;
  /** Yapay zekâ ile boşaltılmadan önceki fotoğraf (geri almak için) */
  originalPhoto?: Blob;
  photoAspect: number;
  analysis: RoomAnalysis | null;
  room: Room;
  /** Fotoğraf görünümündeki kamera ayarları */
  photoCam: { fov: number; camHeight: number; pitch: number };
  items: Omit<PlacedItem, "id">[];
  updatedAt: number;
};

const DB = "velora-odalar";
const STORE = "odalar";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function listRooms(): Promise<SavedRoom[]> {
  try {
    const all = (await tx("readonly", (s) => s.getAll())) as SavedRoom[];
    return all.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function saveRoom(room: SavedRoom) {
  await tx("readwrite", (s) => s.put({ ...room, updatedAt: Date.now() }));
}

export async function deleteRoom(id: string) {
  await tx("readwrite", (s) => s.delete(id));
}

/** Görseli en uzun kenarı `max` piksel olacak biçimde küçültüp JPEG data URL'e çevirir. */
export async function toJpegDataUrl(src: Blob | string, max = 1536, quality = 0.86): Promise<string> {
  const url = typeof src === "string" ? src : URL.createObjectURL(src);
  try {
    const img = new Image();
    if (typeof src === "string" && /^https?:/.test(src)) img.crossOrigin = "anonymous";
    img.src = url;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", quality);
  } finally {
    if (typeof src !== "string") URL.revokeObjectURL(url);
  }
}

/** Yapay zekâdan dönen görseli özgün fotoğrafın piksel ölçüsüne oturtur; perspektif ayarları bozulmasın. */
export async function fitToSize(dataUrl: string, width: number, height: number, quality = 0.88): Promise<Blob> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d")!;
  // en-boy oranı az farklıysa ortadan kırparak doldur
  const k = Math.max(width / img.naturalWidth, height / img.naturalHeight);
  const w = img.naturalWidth * k;
  const h = img.naturalHeight * k;
  ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", quality));
}
