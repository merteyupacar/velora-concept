import * as THREE from "three";
import type { FloorKind } from "./store";

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function planks(ctx: CanvasRenderingContext2D, s: number, base: [number, number, number], seed: number) {
  const r = rng(seed);
  const rows = 16; // 2 m / 16 = 12,5 cm
  const rh = s / rows;
  for (let y = 0; y < rows; y++) {
    let x = -r() * s * 0.5;
    while (x < s) {
      const len = s * (0.35 + r() * 0.4);
      const j = (r() - 0.5) * 34;
      ctx.fillStyle = `rgb(${base[0] + j},${base[1] + j * 0.85},${base[2] + j * 0.7})`;
      ctx.fillRect(x, y * rh, len, rh);
      // damar
      for (let k = 0; k < 9; k++) {
        ctx.strokeStyle = r() > 0.5 ? "rgba(60,36,18,0.10)" : "rgba(255,240,215,0.10)";
        ctx.lineWidth = 0.6 + r();
        const gy = y * rh + r() * rh;
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(x + len * 0.3, gy + (r() - 0.5) * 5, x + len * 0.6, gy + (r() - 0.5) * 5, x + len, gy);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(30,18,10,0.35)";
      ctx.fillRect(x + len - 1, y * rh, 1.5, rh);
      x += len;
    }
    ctx.fillStyle = "rgba(30,18,10,0.3)";
    ctx.fillRect(0, y * rh, s, 1.2);
  }
}

function marble(ctx: CanvasRenderingContext2D, s: number) {
  const r = rng(7);
  ctx.fillStyle = "#e9e3d8";
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 46; i++) {
    ctx.strokeStyle = `rgba(${150 + r() * 40},${135 + r() * 35},${118 + r() * 30},${0.05 + r() * 0.16})`;
    ctx.lineWidth = 0.5 + r() * 2.5;
    ctx.beginPath();
    const x0 = r() * s;
    const y0 = r() * s;
    ctx.moveTo(x0, y0);
    ctx.bezierCurveTo(
      x0 + (r() - 0.5) * 500, y0 + (r() - 0.5) * 500,
      x0 + (r() - 0.5) * 700, y0 + (r() - 0.5) * 700,
      x0 + (r() - 0.5) * 900, y0 + (r() - 0.5) * 900,
    );
    ctx.stroke();
  }
  // 1 m × 1 m karo derzleri
  ctx.fillStyle = "rgba(120,105,90,0.45)";
  for (const p of [0, s / 2]) {
    ctx.fillRect(p, 0, 2, s);
    ctx.fillRect(0, p, s, 2);
  }
}

function concrete(ctx: CanvasRenderingContext2D, s: number) {
  const r = rng(21);
  ctx.fillStyle = "#b8b3ab";
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 5200; i++) {
    const v = r();
    ctx.fillStyle = v > 0.5 ? `rgba(255,255,255,${r() * 0.07})` : `rgba(40,36,32,${r() * 0.07})`;
    const d = 1 + r() * 26;
    ctx.beginPath();
    ctx.arc(r() * s, r() * s, d, 0, Math.PI * 2);
    ctx.fill();
  }
}

const cache = new Map<FloorKind, THREE.CanvasTexture>();

/** 2 m × 2 m'lik bir zemini temsil eden, döşenebilir doku. */
export function floorTexture(kind: FloorKind) {
  const hit = cache.get(kind);
  if (hit) return hit;
  const s = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const ctx = c.getContext("2d")!;
  if (kind === "mese") planks(ctx, s, [201, 165, 122], 3);
  else if (kind === "ceviz") planks(ctx, s, [118, 78, 52], 5);
  else if (kind === "mermer") marble(ctx, s);
  else concrete(ctx, s);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  cache.set(kind, t);
  return t;
}

export const floorOptions: { id: FloorKind; label: string; swatch: string }[] = [
  { id: "mese", label: "Meşe parke", swatch: "#c9a57a" },
  { id: "ceviz", label: "Ceviz parke", swatch: "#764e34" },
  { id: "mermer", label: "Mermer", swatch: "#e9e3d8" },
  { id: "beton", label: "Beton", swatch: "#b8b3ab" },
];

export const wallOptions = ["#efe8dc", "#f6f3ee", "#d9cfc0", "#cfd4cd", "#c9b8a6", "#8f9a92", "#3f3a36"];
