import type { FloorKind } from "./store";

/** Her zemin dokusunun temsil ettiği gerçek kenar uzunluğu (metre). */
export const floorMeters: Record<FloorKind, number> = {
  mese: 2.2,
  ceviz: 1.5,
  mermer: 2.4,
  beton: 2.5,
};

export const floorOptions: { id: FloorKind; label: string; swatch: string }[] = [
  { id: "mese", label: "Meşe laminat", swatch: "/textures/floor_mese_diff.jpg" },
  { id: "ceviz", label: "Balıksırtı parke", swatch: "/textures/floor_ceviz_diff.jpg" },
  { id: "mermer", label: "Doğal taş", swatch: "/textures/floor_mermer_diff.jpg" },
  { id: "beton", label: "Beton", swatch: "/textures/floor_beton_diff.jpg" },
];

export const wallOptions = ["#efe8dc", "#f6f3ee", "#d9cfc0", "#cfd4cd", "#c9b8a6", "#8f9a92", "#3f3a36"];
