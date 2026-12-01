"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Product } from "@/lib/products";

export type RoomMode = "olcu" | "tarama" | "foto" | "ar";
export type FloorKind = "mese" | "ceviz" | "mermer" | "beton";
export type ViewKind = "ic" | "perspektif" | "ust";

export type StudioProduct = Pick<
  Product,
  "slug" | "code" | "name" | "category" | "width_cm" | "height_cm" | "depth_cm" | "image_url" | "model_url" | "mount"
>;

/** y: yerden yükseklik (metre); duvara asılan ürünlerde > 0. */
export type PlacedItem = { id: string; slug: string; x: number; z: number; rot: number; y?: number };

/** Duvara asılan bir ürünün varsayılan yüksekliği: merkezi ~1,5 m'de. */
export function defaultElevation(p: Pick<StudioProduct, "height_cm" | "mount">, ceiling: number) {
  if (p.mount !== "wall") return 0;
  const h = p.height_cm / 100;
  return Math.max(0, Math.min(1.5 - h / 2, ceiling - h - 0.05));
}

export type Room = { width: number; depth: number; height: number; wall: string; floor: FloorKind };
export type PhotoSettings = { fov: number; camHeight: number; pitch: number; grid: boolean };
export type ScanSettings = { scale: number; rot: number; lift: number };

export const ROOM_LIMITS = { width: [2, 9], depth: [2, 9], height: [2.2, 3.6] } as const;

const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

/** Döndürülmüş ayak izinin yarı genişlikleri (metre). */
export function halfExtents(p: Pick<StudioProduct, "width_cm" | "depth_cm">, rot: number): [number, number] {
  const w = p.width_cm / 200;
  const d = p.depth_cm / 200;
  const c = Math.abs(Math.cos(rot));
  const s = Math.abs(Math.sin(rot));
  return [c * w + s * d, s * w + c * d];
}

/** Konumu moda göre sınırlar; ölçülü odada duvarlara yaslar. */
/** Fotoğrafı yüklenmiş "Odam" görünümünde mobilyalar 3D odanın sınırları içinde kalır. */
export function boundMode(s: { mode: RoomMode; activeRoomId: string | null }): RoomMode {
  return s.mode === "foto" && s.activeRoomId ? "olcu" : s.mode;
}

export function constrain(
  mode: RoomMode,
  room: Room,
  p: Pick<StudioProduct, "width_cm" | "depth_cm">,
  x: number,
  z: number,
  rot: number,
  snap = true,
): [number, number] {
  if (mode !== "olcu") {
    const lim = 14;
    return [Math.max(-lim, Math.min(lim, x)), Math.max(-lim, Math.min(lim, z))];
  }
  const [ex, ez] = halfExtents(p, rot);
  const maxX = Math.max(0, room.width / 2 - ex);
  const maxZ = Math.max(0, room.depth / 2 - ez);
  let nx = Math.max(-maxX, Math.min(maxX, x));
  let nz = Math.max(-maxZ, Math.min(maxZ, z));
  if (snap) {
    const s = 0.09;
    if (maxX - Math.abs(nx) < s) nx = Math.sign(nx) * maxX;
    if (maxZ - Math.abs(nz) < s) nz = Math.sign(nz) * maxZ;
  }
  return [nx, nz];
}

type StudioState = {
  mode: RoomMode;
  room: Room;
  photo: PhotoSettings;
  scan: ScanSettings;
  items: PlacedItem[];

  // oturuma özel (saklanmaz)
  selectedId: string | null;
  dragging: boolean;
  view: ViewKind;
  viewNonce: number;
  photoUrl: string | null;
  photoAspect: number;
  scanUrl: string | null;
  scanName: string | null;
  scanSize: [number, number, number] | null;
  scanError: string | null;
  arSlug: string | null;
  renderActive: boolean;
  renderSamples: number;
  /** Müşterinin kendi odası (Odalarım'dan); yokken null */
  activeRoomId: string | null;
  activeRoomName: string | null;
  /** Sahne durunca ışın izlemeye otomatik geçilsin mi. */
  realistic: boolean;

  setMode: (mode: RoomMode, catalog: Map<string, StudioProduct>) => void;
  setRoom: (patch: Partial<Room>, catalog: Map<string, StudioProduct>) => void;
  setPhoto: (patch: Partial<PhotoSettings>) => void;
  setScan: (patch: Partial<ScanSettings>) => void;
  loadPhoto: (url: string, aspect: number) => void;
  loadScan: (url: string | null, name?: string | null) => void;
  setScanSize: (size: [number, number, number] | null) => void;
  setScanError: (msg: string | null) => void;
  setArSlug: (slug: string | null) => void;
  setRenderActive: (v: boolean) => void;
  setRenderSamples: (n: number) => void;
  setActiveRoom: (id: string | null, name?: string | null) => void;
  applyRoom: (v: { room: Room; photo: Partial<PhotoSettings>; items: Omit<PlacedItem, "id">[] }) => void;
  setRealistic: (v: boolean) => void;

  addItem: (p: StudioProduct, catalog: Map<string, StudioProduct>) => string;
  moveItem: (id: string, x: number, z: number) => void;
  rotateItem: (id: string, delta: number, p: StudioProduct) => void;
  liftItem: (id: string, delta: number, p: StudioProduct) => void;
  duplicateItem: (id: string, p: StudioProduct) => void;
  removeItem: (id: string) => void;
  clearItems: () => void;
  select: (id: string | null) => void;
  setDragging: (v: boolean) => void;
  setView: (v: ViewKind) => void;
  loadDesign: (room: Partial<Room>, items: Omit<PlacedItem, "id">[]) => void;
};

const defaultRoom: Room = { width: 4.2, depth: 3.6, height: 2.7, wall: "#efe8dc", floor: "mese" };

export const useStudio = create<StudioState>()(
  persist(
    (set, get) => ({
      mode: "foto",
      room: defaultRoom,
      photo: { fov: 55, camHeight: 1.45, pitch: -6, grid: true },
      scan: { scale: 1, rot: 0, lift: 0 },
      items: [],

      selectedId: null,
      dragging: false,
      view: "ic",
      viewNonce: 0,
      photoUrl: null,
      photoAspect: 4 / 3,
      scanUrl: null,
      scanName: null,
      scanSize: null,
      scanError: null,
      arSlug: null,
      renderActive: false,
      renderSamples: 0,
      activeRoomId: null,
      activeRoomName: null,
      realistic: true,

      setMode: (mode, catalog) =>
        set((s) => {
          if (mode === s.mode) return s;
          let items = s.items;
          if (mode === "foto" && items.length && !s.activeRoomId) {
            // seçkiyi kameranın önüne, yan yana ve yüzü kameraya dönük diz
            const widths = items.map((i) => (catalog.get(i.slug)?.width_cm ?? 80) / 100);
            const total = widths.reduce((a, w) => a + w, 0) + 0.25 * (items.length - 1);
            let cursor = -total / 2;
            items = items.map((i, k) => {
              const x = cursor + widths[k] / 2;
              cursor += widths[k] + 0.25;
              return { ...i, x, z: -3.4, rot: 0 };
            });
          } else if (mode === "olcu" && s.mode === "foto" && items.length && !s.activeRoomId) {
            const cx = items.reduce((a, i) => a + i.x, 0) / items.length;
            const cz = items.reduce((a, i) => a + i.z, 0) / items.length;
            items = items.map((i) => ({ ...i, x: i.x - cx, z: i.z - cz }));
          }
          if (mode === "olcu") {
            items = items.map((i) => {
              const p = catalog.get(i.slug);
              if (!p) return i;
              const [x, z] = constrain("olcu", s.room, p, i.x, i.z, i.rot, false);
              return { ...i, x, z };
            });
          }
          return { mode, items, view: mode === "olcu" ? "ic" : "perspektif", viewNonce: s.viewNonce + 1, selectedId: null, renderActive: false, renderSamples: 0 };
        }),

      setRoom: (patch, catalog) =>
        set((s) => {
          const room = { ...s.room, ...patch };
          const items =
            boundMode(s) === "olcu"
              ? s.items.map((i) => {
                  const p = catalog.get(i.slug);
                  if (!p) return i;
                  // duvara yaslı parçalar duvarla birlikte hareket etsin
                  const [oex, oez] = halfExtents(p, i.rot);
                  const atX = Math.abs(Math.abs(i.x) - (s.room.width / 2 - oex)) < 0.02;
                  const atZ = Math.abs(Math.abs(i.z) - (s.room.depth / 2 - oez)) < 0.02;
                  const tx = atX ? Math.sign(i.x) * 99 : i.x;
                  const tz = atZ ? Math.sign(i.z) * 99 : i.z;
                  const [x, z] = constrain("olcu", room, p, tx, tz, i.rot, false);
                  return { ...i, x, z };
                })
              : s.items;
          return { room, items };
        }),

      setPhoto: (patch) => set((s) => ({ photo: { ...s.photo, ...patch } })),
      setScan: (patch) => set((s) => ({ scan: { ...s.scan, ...patch } })),

      loadPhoto: (url, aspect) =>
        set((s) => {
          if (s.photoUrl) URL.revokeObjectURL(s.photoUrl);
          return {
            photoUrl: url,
            photoAspect: aspect,
            photo: { ...s.photo, fov: aspect >= 1 ? 52 : 68 },
          };
        }),

      loadScan: (url, name = null) =>
        set((s) => {
          if (s.scanUrl) URL.revokeObjectURL(s.scanUrl);
          return {
            scanUrl: url,
            scanName: name,
            scanSize: null,
            scanError: null,
            scan: { scale: 1, rot: 0, lift: 0 },
            viewNonce: s.viewNonce + 1,
          };
        }),
      setScanSize: (scanSize) => set({ scanSize }),
      setScanError: (scanError) => set({ scanError }),
      setArSlug: (arSlug) => set({ arSlug }),
      setRenderActive: (renderActive) => set({ renderActive, renderSamples: 0 }),
      setRenderSamples: (renderSamples) => set({ renderSamples }),
      setActiveRoom: (activeRoomId, activeRoomName = null) => set({ activeRoomId, activeRoomName }),
      applyRoom: ({ room, photo, items }) =>
        set((s) => ({
          room,
          photo: { ...s.photo, ...photo },
          items: items.map((i) => ({ ...i, id: uid() })),
          selectedId: null,
          viewNonce: s.viewNonce + 1,
        })),
      setRealistic: (realistic) => set({ realistic }),

      addItem: (p, catalog) => {
        const s = get();
        const id = uid();
        const n = s.items.length;
        let x = 0;
        let z = 0;
        let rot = 0;
        if (s.mode === "foto" && !s.activeRoomId) {
          x = ((n % 3) - 1) * 0.9 * (n ? 1 : 0);
          z = -3.2;
        } else if (boundMode(s) === "olcu") {
          // sırayla arka duvar, sol duvar, sağ duvar ve oda ortasında boş yer ara
          const free = (cx: number, cz: number, ex: number, ez: number) =>
            s.items.every((i) => {
              const q = catalog.get(i.slug);
              const [ix, iz] = q ? halfExtents(q, i.rot) : [0.4, 0.4];
              return Math.abs(i.x - cx) >= ex + ix + 0.06 || Math.abs(i.z - cz) >= ez + iz + 0.06;
            });
          const spread = (max: number) => {
            const out = [0];
            for (let k = 1; k * 0.1 <= max + 1e-6; k++) out.push(-k * 0.1, k * 0.1);
            return out;
          };
          const tries: { r: number; along: "x" | "z"; fixed: (ex: number, ez: number) => number }[] = [
            { r: 0, along: "x", fixed: (_ex, ez) => -s.room.depth / 2 + ez },
            { r: Math.PI / 2, along: "z", fixed: (ex) => -s.room.width / 2 + ex },
            { r: -Math.PI / 2, along: "z", fixed: (ex) => s.room.width / 2 - ex },
            { r: 0, along: "x", fixed: () => 0 },
          ];
          let found = false;
          for (const t of tries) {
            const [ex, ez] = halfExtents(p, t.r);
            if (ex > s.room.width / 2 || ez > s.room.depth / 2) continue;
            const f = t.fixed(ex, ez);
            const max = t.along === "x" ? s.room.width / 2 - ex : s.room.depth / 2 - ez;
            for (const v of spread(max)) {
              const cx = t.along === "x" ? v : f;
              const cz = t.along === "x" ? f : v;
              if (free(cx, cz, ex, ez)) {
                x = cx;
                z = cz;
                rot = t.r;
                found = true;
                break;
              }
            }
            if (found) break;
          }
          [x, z] = constrain("olcu", s.room, p, x, z, rot, false);
        } else {
          x = ((n % 3) - 1) * 0.8 * (n ? 1 : 0);
          z = 0;
        }
        const y = defaultElevation(p, boundMode(s) === "olcu" ? s.room.height : 3);
        set({ items: [...s.items, { id, slug: p.slug, x, z, y, rot: rot < 0 ? rot + Math.PI * 2 : rot }], selectedId: id });
        return id;
      },

      moveItem: (id, x, z) =>
        set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, x, z } : i)) })),

      rotateItem: (id, delta, p) =>
        set((s) => ({
          items: s.items.map((i) => {
            if (i.id !== id) return i;
            let rot = (i.rot + delta) % (Math.PI * 2);
            if (rot < 0) rot += Math.PI * 2;
            const [x, z] = constrain(boundMode(s), s.room, p, i.x, i.z, rot, false);
            return { ...i, rot, x, z };
          }),
        })),

      liftItem: (id, delta, p) =>
        set((s) => {
          const max = Math.max(0, (boundMode(s) === "olcu" ? s.room.height : 3.5) - p.height_cm / 100);
          return {
            items: s.items.map((i) =>
              i.id === id ? { ...i, y: Math.round(Math.max(0, Math.min(max, (i.y ?? 0) + delta)) * 100) / 100 } : i,
            ),
          };
        }),

      duplicateItem: (id, p) => {
        const s = get();
        const src = s.items.find((i) => i.id === id);
        if (!src) return;
        const nid = uid();
        const [ex] = halfExtents(p, src.rot);
        const [x, z] = constrain(boundMode(s), s.room, p, src.x + ex * 2 + 0.15, src.z, src.rot, false);
        set({ items: [...s.items, { ...src, id: nid, x, z }], selectedId: nid });
      },

      removeItem: (id) =>
        set((s) => ({
          items: s.items.filter((i) => i.id !== id),
          selectedId: s.selectedId === id ? null : s.selectedId,
        })),
      clearItems: () => set({ items: [], selectedId: null }),
      select: (selectedId) => set({ selectedId }),
      setDragging: (dragging) => set({ dragging }),
      setView: (view) => set((s) => ({ view, viewNonce: s.viewNonce + 1 })),

      loadDesign: (room, items) =>
        set((s) => ({
          mode: "olcu",
          room: { ...defaultRoom, ...room },
          items: items.map((i) => ({ ...i, id: uid() })),
          selectedId: null,
          view: "ic",
          viewNonce: s.viewNonce + 1,
        })),
    }),
    {
      name: "velora-studyo",
      version: 1,
      partialize: (s) => ({
        // fotoğraf ve tarama dosyaları cihazda kalır; yenilemede ölçülü odaya dönülür
        mode: s.mode === "ar" ? "ar" : s.mode === "foto" ? "foto" : "olcu",
        room: s.room,
        realistic: s.realistic,
        items: s.mode === "foto" ? [] : s.items,
      }),
    },
  ),
);
