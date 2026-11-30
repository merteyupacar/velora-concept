/**
 * Model üretim kiti: tüm ürün modellerinin paylaştığı yardımcılar.
 * Ölçüler metre; orijin taban merkezinde (y = 0 zemin); ön yüz +Z.
 * Tarayıcıda çalışır (dokular <canvas> / <img> ile).
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type V3 = [number, number, number];

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Dışarıdan yüklenen fotoğraf dokuları (public/textures). */
export type TexSet = Record<string, HTMLImageElement>;

export function imgTex(img: HTMLImageElement, srgb: boolean) {
  const t = new THREE.Texture(img);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.userData.mimeType = "image/jpeg";
  t.needsUpdate = true;
  return t;
}

/** diff + normal + pürüzlülük haritalarından PBR malzeme. */
export function pbr(
  name: string,
  tex: TexSet,
  key: string,
  opts: { roughness?: number; normalScale?: number; color?: number } = {},
) {
  return new THREE.MeshStandardMaterial({
    name,
    color: opts.color ?? 0xffffff,
    map: imgTex(tex[`${key}_diff`], true),
    normalMap: imgTex(tex[`${key}_nor`], false),
    roughnessMap: imgTex(tex[`${key}_rough`], false),
    roughness: opts.roughness ?? 1,
    normalScale: new THREE.Vector2(opts.normalScale ?? 1, opts.normalScale ?? 1),
    metalness: 0,
  });
}

export type UVOpts = { meters: number; vMeters?: number; ou?: number; ov?: number; rotate?: boolean };

/** UV'leri fiziksel ölçüye göre kutu projeksiyonuyla üretir (1 doku = meters metre). */
export function projectUV(g: THREE.BufferGeometry, o: UVOpts) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const vm = o.vMeters ?? o.meters;
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    let u: number;
    let v: number;
    if (ax >= ay && ax >= az) {
      u = pos.getZ(i);
      v = pos.getY(i);
    } else if (ay >= az) {
      u = pos.getX(i);
      v = pos.getZ(i);
    } else {
      u = pos.getX(i);
      v = pos.getY(i);
    }
    if (o.rotate) [u, v] = [v, u];
    uv.setXY(i, u / o.meters + (o.ou ?? 0), v / vm + (o.ov ?? 0));
  }
}

/** Kenarları hafif yuvarlatılmış kutu: gerçek mobilyadaki pah, ışığı yakalar. */
export function box(w: number, h: number, d: number, mat: THREE.Material, pos: V3, tex?: UVOpts, radius = 0.0025) {
  const min = Math.min(w, h, d);
  const g =
    min >= 0.012 && radius > 0
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, min * 0.3))
      : new THREE.BoxGeometry(w, h, d);
  if (tex) projectUV(g, tex);
  const m = new THREE.Mesh(g, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  return m;
}

export function std(params: THREE.MeshStandardMaterialParameters & { name: string }) {
  return new THREE.MeshStandardMaterial(params);
}


export { THREE, RoundedBoxGeometry, mergeGeometries };
