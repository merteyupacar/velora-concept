/**
 * Grup: tables — konsollar, TV ünitesi, makyaj bavulu ve makyaj masaları.
 *
 * Tüm ölçüler metre; orijin taban merkezinde (y = 0 zemin), ön yüz +Z.
 * Statik parçalar malzeme başına tek mesh'te birleştirilir (Bag), böylece
 * GLB küçük ve düğüm sayısı az kalır.
 */
import {
  THREE,
  canvasTexture,
  mergeGeometries,
  projectUV,
  rng,
  RoundedBoxGeometry,
  std,
  type TexSet,
  type UVOpts,
  type V3,
} from "../kit";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Geo = THREE.BufferGeometry;
type P2 = [number, number];

/* ------------------------------------------------------------------ */
/* Ortak yardımcılar                                                   */
/* ------------------------------------------------------------------ */

/** Malzeme başına geometri torbası: sonunda her malzeme tek mesh olur. */
class Bag {
  private m = new Map<THREE.Material, Geo[]>();
  add(mat: THREE.Material, ...gs: Geo[]) {
    const a = this.m.get(mat) ?? [];
    a.push(...gs);
    this.m.set(mat, a);
  }
  into(g: THREE.Group) {
    for (const [mat, gs] of this.m) {
      const list = gs.map((x) => {
        const y = x.index ? x.toNonIndexed() : x;
        for (const k of Object.keys(y.attributes)) {
          if (k !== "position" && k !== "normal" && k !== "uv") y.deleteAttribute(k);
        }
        y.clearGroups();
        return y;
      });
      const m0 = mergeGeometries(list, false);
      if (!m0) throw new Error("birleştirme hatası: " + mat.name);
      // ortak köşeleri birleştir → indeksli, çok daha küçük GLB
      const merged = mergeVertices(m0, 1e-5);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = mat.name;
      if ((mat as THREE.MeshStandardMaterial).transparent) mesh.renderOrder = 2;
      g.add(mesh);
    }
    this.m.clear();
  }
}

/** Konumlandırılmış (hafif yuvarlatılmış) kutu geometrisi. */
function gb(w: number, h: number, d: number, p: V3, r = 0.002, uv?: UVOpts): Geo {
  const min = Math.min(w, h, d);
  const g =
    r > 0 && min >= 0.008 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, min * 0.3)) : new THREE.BoxGeometry(w, h, d);
  if (uv) projectUV(g, uv);
  g.translate(p[0], p[1], p[2]);
  return g;
}

/** Silindir; eksen x | y | z. */
function gcyl(rt: number, rb: number, len: number, p: V3, axis: "x" | "y" | "z" = "y", seg = 16): Geo {
  const g = new THREE.CylinderGeometry(rt, rb, len, seg);
  if (axis === "x") g.rotateZ(-Math.PI / 2);
  if (axis === "z") g.rotateX(Math.PI / 2);
  g.translate(p[0], p[1], p[2]);
  return g;
}

function gsph(r: number, p: V3, ws = 16, hs = 12): Geo {
  const g = new THREE.SphereGeometry(r, ws, hs);
  g.translate(p[0], p[1], p[2]);
  return g;
}

/** Öne (+Z) bakan yarım silindir: yiv / nervür. vertical=false → yatay. */
function gflute(r: number, len: number, p: V3, vertical = true, seg = 6): Geo {
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, false, -Math.PI / 2, Math.PI);
  if (!vertical) g.rotateZ(Math.PI / 2);
  g.translate(p[0], p[1], p[2]);
  return g;
}

/** Köşeleri yuvarlatılmış dikdörtgen konturu (CCW). Köşe sırası: (x0,y0),(x1,y0),(x1,y1),(x0,y1). */
function rrect(x0: number, x1: number, y0: number, y1: number, r: number | number[], seg = 10) {
  const R = typeof r === "number" ? [r, r, r, r] : r;
  const lim = Math.min(x1 - x0, y1 - y0) / 2 - 1e-4;
  const pts: THREE.Vector2[] = [];
  const corner = (cx: number, cy: number, rad: number, a0: number, px: number, py: number) => {
    rad = Math.min(rad, lim);
    if (rad < 1e-4) {
      pts.push(new THREE.Vector2(px, py));
      return;
    }
    const ccx = cx === x0 ? cx + rad : cx - rad;
    const ccy = cy === y0 ? cy + rad : cy - rad;
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (Math.PI / 2) * (i / seg);
      pts.push(new THREE.Vector2(ccx + rad * Math.cos(a), ccy + rad * Math.sin(a)));
    }
  };
  corner(x0, y0, R[0], Math.PI, x0, y0);
  corner(x1, y0, R[1], Math.PI * 1.5, x1, y0);
  corner(x1, y1, R[2], 0, x1, y1);
  corner(x0, y1, R[3], Math.PI / 2, x0, y1);
  return pts;
}

/** Plan (x,z) konturunu yukarı doğru y0..y0+h arasında ekstrüde eder. */
function extrudeUp(pts: THREE.Vector2[], y0: number, h: number, bev = 0, curve = 12): Geo {
  const shape = new THREE.Shape(pts);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: h - 2 * bev,
    bevelEnabled: bev > 0,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 3,
    curveSegments: curve,
  });
  g.rotateX(-Math.PI / 2); // şekil y → -z, ekstrüzyon → +y
  g.translate(0, y0 + bev, 0);
  return g;
}

/**
 * Plan görünüşü yuvarlatılmış tabla. Yarıçap sırası:
 * [arka-sol, arka-sağ, ön-sağ, ön-sol].
 */
function planSlab(x0: number, x1: number, z0: number, z1: number, r: number | number[], y0: number, h: number, bev = 0) {
  const R = (typeof r === "number" ? [r, r, r, r] : r).map((v) => Math.max(0, v - bev));
  return extrudeUp(rrect(x0 + bev, x1 - bev, -z1 + bev, -z0 - bev, R), y0, h, bev);
}

/** Nokta listesinden (x,z) plan konturu. */
function planPts(p: P2[]) {
  return p.map(([x, z]) => new THREE.Vector2(x, -z));
}

/** Yay noktaları (plan veya düzlem), a0→a1. */
function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, n: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

/** Canvas dokusunu GLB'ye JPEG olarak yazdır (boyut bütçesi). */
function jpeg<T extends THREE.Texture>(t: T, srgb = true) {
  t.userData.mimeType = "image/jpeg";
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

/** Dikey yivli (nervürlü) normal haritası: bir karoda n yiv. */
function fluteNormal(n: number, strength = 0.8) {
  const t = canvasTexture(256, 8, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    for (let x = 0; x < w; x++) {
      const u = (((x + 0.5) / w) * n) % 1;
      const s = 2 * u - 1;
      const nx = (s / Math.sqrt(Math.max(0.06, 1 - s * s))) * strength;
      const l = Math.hypot(nx, 1);
      const r = ((nx / l) * 0.5 + 0.5) * 255;
      const b = ((1 / l) * 0.5 + 0.5) * 255;
      for (let y = 0; y < h; y++) {
        const i = (y * w + x) * 4;
        img.data[i] = r;
        img.data[i + 1] = 128;
        img.data[i + 2] = b;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });
  return jpeg(t, false);
}

/** Torna profili (LatheGeometry): [yarıçap, y] noktaları. */
function glathe(prof: P2[], p: V3, seg = 20): Geo {
  const g = new THREE.LatheGeometry(
    prof.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  );
  g.translate(p[0], p[1], p[2]);
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-19 · Viola Konsol — 130 × 90 × 40 cm                              */
/* ------------------------------------------------------------------ */

/**
 * Bordo lake şifonyer: köşe dikmeleri ayak olarak zemine iner, yüz çerçevesi
 * içinde üstte 4 küçük, altta 2×2 geniş çekmece. Çekmece önlerinde ince
 * kabartma çıta çerçeve, nikel rozetli damla (ahşap top) kulplar.
 */
function buildViola() {
  const W = 1.3,
    D = 0.4;
  const g = new THREE.Group();
  g.name = "VC-19 Viola Konsol";

  const lake = std({ name: "Bordo lake", color: 0x7f3a48, roughness: 0.45 });
  const shadow = std({ name: "Derz", color: 0x22090f, roughness: 0.95 });
  const nickel = std({ name: "Nikel", color: 0xe6e3dc, metalness: 0.65, roughness: 0.22 });
  const ball = std({ name: "Koyu ahşap top", color: 0x3a2318, roughness: 0.42 });
  const b = new Bag();

  // üst tabla (2 cm taşmalı)
  b.add(lake, gb(W, 0.03, D, [0, 0.885, 0], 0.004));

  const bw = 1.26;
  const xo = bw / 2;
  const zf = 0.18; // ön yüz düzlemi
  const zb = -0.19;
  const P = 0.045; // dikme kesiti

  // köşe dikmeleri = ayaklar
  for (const sx of [-1, 1]) {
    for (const zc of [zf - P / 2, zb + P / 2]) b.add(lake, gb(P, 0.87, P, [sx * (xo - P / 2), 0.435, zc], 0.003));
    // yan panel
    b.add(lake, gb(0.018, 0.77, zf - zb - 2 * P + 0.004, [sx * (xo - 0.014), 0.485, (zf + zb) / 2], 0.002));
  }
  // arka panel ve gövde içi gölge
  b.add(lake, gb(bw - 2 * P + 0.004, 0.77, 0.012, [0, 0.485, zb + 0.008]));
  b.add(shadow, gb(bw - 2 * P, 0.72, 0.01, [0, 0.48, zf - 0.025]));

  // yüz çerçevesi: kayıtlar ve dikmeler
  const iw = bw - 2 * P; // 1.17
  const rail = (y0: number, y1: number) => b.add(lake, gb(iw, y1 - y0, 0.02, [0, (y0 + y1) / 2, zf - 0.01], 0.0015));
  rail(0.1, 0.143);
  rail(0.39, 0.41);
  rail(0.605, 0.628);
  rail(0.818, 0.87);
  const stile = (x: number, w: number, y0: number, y1: number) =>
    b.add(lake, gb(w, y1 - y0, 0.02, [x, (y0 + y1) / 2, zf - 0.01], 0.0015));
  stile(0, 0.022, 0.143, 0.818);
  stile(-0.298, 0.018, 0.628, 0.818);
  stile(0.298, 0.018, 0.628, 0.818);

  // çekmeceler
  const rows: [number, number][] = [
    [0.143, 0.39],
    [0.41, 0.605],
    [0.628, 0.818],
  ];
  const wide: [number, number][] = [
    [-0.585, -0.011],
    [0.011, 0.585],
  ];
  const small: [number, number][] = [
    [-0.585, -0.307],
    [-0.289, -0.011],
    [0.011, 0.289],
    [0.307, 0.585],
  ];
  const gap = 0.003;
  const handle = (x: number, y: number) => {
    // rozet + top başlı sap + koyu ahşap damla
    b.add(nickel, gcyl(0.0095, 0.0105, 0.006, [x, y, zf + 0.003], "z", 18));
    b.add(nickel, gsph(0.0058, [x, y, zf + 0.0075], 14, 10));
    b.add(nickel, gcyl(0.0022, 0.0022, 0.018, [x, y - 0.011, zf + 0.0105], "y", 8));
    b.add(nickel, gcyl(0.0024, 0.0048, 0.006, [x, y - 0.021, zf + 0.0105], "y", 12));
    b.add(ball, gsph(0.0105, [x, y - 0.033, zf + 0.0105], 16, 12));
  };
  const drawer = (x0: number, x1: number, y0: number, y1: number, nh: number) => {
    const w = x1 - x0 - 2 * gap;
    const h = y1 - y0 - 2 * gap;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    b.add(lake, gb(w, h, 0.018, [cx, cy, zf - 0.009], 0.002));
    // kabartma çıta çerçeve
    const e = 0.011,
      sw = 0.014,
      z = zf + 0.002;
    b.add(lake, gb(w - 2 * e, sw, 0.007, [cx, cy + h / 2 - e - sw / 2, z], 0.003));
    b.add(lake, gb(w - 2 * e, sw, 0.007, [cx, cy - h / 2 + e + sw / 2, z], 0.003));
    b.add(lake, gb(sw, h - 2 * e - 2 * sw, 0.007, [cx - w / 2 + e + sw / 2, cy, z], 0.003));
    b.add(lake, gb(sw, h - 2 * e - 2 * sw, 0.007, [cx + w / 2 - e - sw / 2, cy, z], 0.003));
    if (nh === 1) handle(cx, cy + 0.012);
    else for (const s of [-1, 1]) handle(cx + s * 0.145, cy + 0.012);
  };
  for (const [x0, x1] of small) drawer(x0, x1, rows[2][0], rows[2][1], 1);
  for (const r of [rows[0], rows[1]]) for (const [x0, x1] of wide) drawer(x0, x1, r[0], r[1], 2);

  b.into(g);
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-25 · Navi Konsol — 100 × 80 × 45 cm                               */
/* ------------------------------------------------------------------ */

/** Dışbükey çokgen içinde, verilen açıda paralel çıtalar (Cyrus–Beck kırpma). */
function slatsIn(
  poly: P2[],
  ang: number,
  pitch: number,
  w: number,
  gap: number,
  z: number,
  depth: number,
  out: Geo[],
) {
  const d: P2 = [Math.cos(ang), Math.sin(ang)];
  const n: P2 = [-d[1], d[0]];
  const c: P2 = [0, 0];
  for (const p of poly) {
    c[0] += p[0] / poly.length;
    c[1] += p[1] / poly.length;
  }
  let lo = Infinity,
    hi = -Infinity;
  for (const p of poly) {
    const s = p[0] * n[0] + p[1] * n[1];
    lo = Math.min(lo, s);
    hi = Math.max(hi, s);
  }
  for (let s = lo + pitch * 0.5; s < hi; s += pitch) {
    let t0 = -1e9,
      t1 = 1e9,
      ok = true;
    for (let i = 0; i < poly.length && ok; i++) {
      const a = poly[i],
        bb = poly[(i + 1) % poly.length];
      let m: P2 = [-(bb[1] - a[1]), bb[0] - a[0]];
      if (m[0] * (c[0] - a[0]) + m[1] * (c[1] - a[1]) < 0) m = [-m[0], -m[1]];
      const ml = Math.hypot(m[0], m[1]);
      m = [m[0] / ml, m[1] / ml];
      // m·(n*s + d*t - a) >= gap
      const base = m[0] * (n[0] * s - a[0]) + m[1] * (n[1] * s - a[1]);
      const den = m[0] * d[0] + m[1] * d[1];
      const num = gap - base;
      if (Math.abs(den) < 1e-9) {
        if (num > 0) ok = false;
      } else if (den > 0) t0 = Math.max(t0, num / den);
      else t1 = Math.min(t1, num / den);
    }
    if (!ok || t1 - t0 < 0.012) continue;
    const tm = (t0 + t1) / 2;
    const bx = new THREE.BoxGeometry(t1 - t0, w, depth);
    bx.rotateZ(ang);
    bx.translate(n[0] * s + d[0] * tm, n[1] * s + d[1] * tm, z);
    out.push(bx);
  }
}

/**
 * Lacivert lake konsol: korniş ve kaideli klasik gövde, köşelerde konsol
 * (bracket) ayaklar. Solda yivli çekmeceler, sağda geometrik çıta desenli
 * kapak; altın tonlu çubuk kulplar ve yuvarlak kapak düğmesi.
 */
function buildNavi() {
  const W = 1.0,
    D = 0.45;
  const g = new THREE.Group();
  g.name = "VC-25 Navi Konsol";

  const navy = std({ name: "Lacivert lake", color: 0x353f58, roughness: 0.38 });
  const shadow = std({ name: "Derz", color: 0x0a0d15, roughness: 0.95 });
  const gold = std({ name: "Altın kulp", color: 0xd8b065, metalness: 0.7, roughness: 0.28 });
  const b = new Bag();

  /* --- kaide ve konsol ayaklar --- */
  b.add(navy, gb(W, 0.068, D, [0, 0.066, 0], 0.003));
  b.add(navy, gb(0.985, 0.024, 0.44, [0, 0.112, -0.005], 0.009));
  const footShape = (o: number, dir: number) => {
    const s = new THREE.Shape();
    s.moveTo(o, 0);
    s.lineTo(o + dir * 0.082, 0);
    s.bezierCurveTo(o + dir * 0.1, 0, o + dir * 0.103, 0.03, o + dir * 0.118, 0.033);
    s.lineTo(o, 0.033);
    s.lineTo(o, 0);
    return s;
  };
  const fd = 0.075;
  for (const [o, dir] of [
    [-W / 2, 1],
    [W / 2, -1],
  ] as P2[]) {
    for (const z0 of [D / 2 - fd, -D / 2]) {
      const f = new THREE.ExtrudeGeometry(footShape(o, dir), { depth: fd, bevelEnabled: false, curveSegments: 8 });
      f.translate(0, 0, z0);
      b.add(navy, f);
    }
  }
  for (const [o, dir] of [
    [-D / 2, 1],
    [D / 2, -1],
  ] as P2[]) {
    for (const x0 of [-W / 2, W / 2 - fd]) {
      const f = new THREE.ExtrudeGeometry(footShape(o, dir), { depth: fd, bevelEnabled: false, curveSegments: 8 });
      f.rotateY(Math.PI / 2); // şekil x → -z, ekstrüzyon → +x
      f.translate(x0, 0, 0);
      b.add(navy, f);
    }
  }

  /* --- gövde ve korniş --- */
  const zf = 0.18;
  b.add(navy, gb(0.94, 0.625, 0.395, [0, 0.4365, (zf - 0.215) / 2], 0.003));
  b.add(navy, gb(0.955, 0.013, 0.42, [0, 0.7555, -0.225 + 0.21], 0.004));
  b.add(navy, gb(0.975, 0.014, 0.437, [0, 0.768, -0.225 + 0.2185], 0.005));
  b.add(navy, gb(W, 0.025, D, [0, 0.7875, 0], 0.006));

  /* --- çerçeveli önler --- */
  const zP = 0.188; // ön plaka merkezi (0.18..0.196)
  const fr = 0.03; // çerçeve genişliği
  const framed = (x0: number, x1: number, y0: number, y1: number) => {
    const w = x1 - x0,
      h = y1 - y0,
      cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2;
    b.add(navy, gb(w, h, 0.016, [cx, cy, zP], 0.003));
    const z = 0.199;
    b.add(navy, gb(w, fr, 0.01, [cx, y1 - fr / 2, z], 0.004));
    b.add(navy, gb(w, fr, 0.01, [cx, y0 + fr / 2, z], 0.004));
    b.add(navy, gb(fr, h - 2 * fr + 0.002, 0.01, [x0 + fr / 2, cy, z], 0.004));
    b.add(navy, gb(fr, h - 2 * fr + 0.002, 0.01, [x1 - fr / 2, cy, z], 0.004));
    // iç pah çıtası (ince ikinci kademe)
    const e = fr + 0.004;
    b.add(navy, gb(w - 2 * e, 0.006, 0.006, [cx, y1 - e - 0.003, 0.197], 0));
    b.add(navy, gb(w - 2 * e, 0.006, 0.006, [cx, y0 + e + 0.003, 0.197], 0));
    b.add(navy, gb(0.006, h - 2 * e, 0.006, [x0 + e + 0.003, cy, 0.197], 0));
    b.add(navy, gb(0.006, h - 2 * e, 0.006, [x1 - e - 0.003, cy, 0.197], 0));
    return { ix0: x0 + e + 0.008, ix1: x1 - e - 0.008, iy0: y0 + e + 0.008, iy1: y1 - e - 0.008 };
  };
  const flutes = (x0: number, x1: number, y0: number, y1: number) => {
    const pitch = 0.0125;
    const n = Math.floor((x1 - x0) / pitch);
    const st = (x0 + x1) / 2 - ((n - 1) * pitch) / 2;
    for (let i = 0; i < n; i++) b.add(navy, gflute(0.0042, y1 - y0, [st + i * pitch, (y0 + y1) / 2, 0.196]));
  };
  const bar = (x: number, y: number) => {
    const zc = 0.218;
    b.add(gold, gcyl(0.0055, 0.0055, 0.15, [x, y, zc], "x", 14));
    for (const s of [-1, 1]) {
      b.add(gold, gcyl(0.0042, 0.0042, 0.022, [x + s * 0.06, y, 0.207], "z", 10));
      b.add(gold, gcyl(0.0075, 0.0075, 0.004, [x + s * 0.066, y, zc], "x", 14));
      b.add(gold, gsph(0.0075, [x + s * 0.079, y, zc], 14, 10));
    }
  };

  // sol: üst çekmece
  const L0 = -0.447,
    L1 = 0.064;
  let a = framed(L0, L1, 0.548, 0.734);
  flutes(a.ix0, a.ix1, a.iy0, a.iy1);
  bar((L0 + L1) / 2, 0.641);
  // sol: alt çerçeve içinde iki yivli çekmece
  a = framed(L0, L1, 0.14, 0.536);
  const split = 0.335;
  flutes(a.ix0, a.ix1, split + 0.004, a.iy1);
  flutes(a.ix0, a.ix1, a.iy0, split - 0.004);
  b.add(shadow, gb(a.ix1 - a.ix0 + 0.01, 0.004, 0.004, [(L0 + L1) / 2, split, 0.197], 0));
  bar((L0 + L1) / 2, 0.43);
  bar((L0 + L1) / 2, 0.245);

  // sağ: geometrik desenli kapak
  const R0 = 0.083,
    R1 = 0.452;
  a = framed(R0, R1, 0.14, 0.734);
  const U = (u: number) => a.ix0 + u * (a.ix1 - a.ix0);
  const V = (v: number) => a.iy0 + v * (a.iy1 - a.iy0);
  const poly = (p: P2[]) => p.map(([u, v]) => [U(u), V(v)] as P2);
  const angOf = (p: P2, q: P2) => Math.atan2(V(q[1]) - V(p[1]), U(q[0]) - U(p[0]));
  const slats: Geo[] = [];
  const S = (pp: P2[], ang: number) => slatsIn(poly(pp), ang, 0.0135, 0.0078, 0.004, 0.198, 0.006, slats);
  S(
    [
      [0, 1],
      [0, 0.5],
      [0.5, 0.75],
      [0.5, 1],
    ],
    angOf([0, 0.5], [0.5, 0.75]),
  );
  S(
    [
      [0, 0],
      [0.5, 0.275],
      [0.5, 0.75],
      [0, 0.5],
    ],
    Math.PI / 2,
  );
  S(
    [
      [0, 0],
      [0.6, 0],
      [1, 0.3],
      [1, 0.55],
    ],
    angOf([0, 0], [1, 0.55]),
  );
  S(
    [
      [0.6, 0],
      [1, 0],
      [1, 0.3],
    ],
    0,
  );
  S(
    [
      [0.5, 0.275],
      [1, 0.55],
      [1, 0.62],
      [0.5, 0.9],
    ],
    angOf([0.5, 0.9], [1, 0.62]),
  );
  S(
    [
      [0.5, 0.9],
      [1, 0.62],
      [1, 1],
      [0.5, 1],
    ],
    0,
  );
  b.add(navy, ...slats);
  // kapak düğmesi
  const kx = R0 + 0.028,
    ky = 0.437;
  b.add(gold, gcyl(0.006, 0.0075, 0.014, [kx, ky, 0.203], "z", 14));
  b.add(gold, gcyl(0.0165, 0.0165, 0.01, [kx, ky, 0.215], "z", 24));
  const dome = new THREE.SphereGeometry(0.0165, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.scale(1, 0.4, 1);
  dome.rotateX(Math.PI / 2);
  dome.translate(kx, ky, 0.22);
  b.add(gold, dome);

  b.into(g);
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-17 · AURA Klasik TV Konsolu — 240 × 45 × 40 cm                    */
/* ------------------------------------------------------------------ */

/**
 * Plan görünüşü stadyum (iki ucu yarım daire) gövde; üst ve alt tablalar
 * yuvarlak burunlu. Ortada beş kemerli, nervürlü camlı kapak ve kemerler
 * arasında torna babalar; iki yanda ikişer çekmece (stadyum fitil + altın
 * topuz). Altı adet torna ayak.
 */
function buildAura() {
  const W = 2.4,
    D = 0.4;
  const g = new THREE.Group();
  g.name = "VC-17 AURA Klasik TV Konsolu";

  const paint = std({ name: "Vizon-antrasit lake", color: 0x6a645e, roughness: 0.36 });
  const legMat = std({ name: "Koyu lake ayak", color: 0x2b2826, roughness: 0.38 });
  const bead = std({ name: "Şampanya fitil", color: 0xb4aca0, metalness: 0.5, roughness: 0.32 });
  const gold = std({ name: "Altın topuz", color: 0xe0b45c, metalness: 0.7, roughness: 0.22 });
  const inner = std({ name: "Vitrin içi", color: 0x6d5847, roughness: 0.8 });
  const glass = std({
    name: "Nervürlü cam",
    color: 0xd9b48c,
    roughness: 0.06,
    metalness: 0.1,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    normalMap: fluteNormal(8, 1.2),
  });
  const b = new Bag();

  // tablalar ve stadyum gövde
  b.add(paint, planSlab(-W / 2, W / 2, -D / 2, D / 2, 0.2, 0.42, 0.03, 0.01));
  b.add(paint, planSlab(-W / 2, W / 2, -D / 2, D / 2, 0.2, 0.13, 0.03, 0.01));
  b.add(paint, planSlab(-1.17, 1.17, -0.17, 0.17, 0.17, 0.16, 0.26));

  const zf = 0.17; // gövde ön düzlemi
  // çekmeceler: iki yanda 2 sıra
  const rows: P2[] = [
    [0.1625, 0.2885],
    [0.2915, 0.4175],
  ];
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -0.877 : 0.273,
      x1 = x0 + 0.604;
    const cx = (x0 + x1) / 2;
    for (const [y0, y1] of rows) {
      const cy = (y0 + y1) / 2,
        w = x1 - x0,
        h = y1 - y0;
      b.add(paint, gb(w, h, 0.016, [cx, cy, zf + 0.008], 0.004));
      // stadyum fitil
      const pts = rrect(-w / 2 + 0.03, w / 2 - 0.03, -h / 2 + 0.024, h / 2 - 0.024, 1, 12);
      const p3: THREE.Vector3[] = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i],
          q = pts[(i + 1) % pts.length];
        const L = p.distanceTo(q);
        const n = Math.max(1, Math.ceil(L / 0.03));
        for (let k = 0; k < n; k++) {
          const t = k / n;
          p3.push(new THREE.Vector3(cx + p.x + (q.x - p.x) * t, cy + p.y + (q.y - p.y) * t, zf + 0.0165));
        }
      }
      const curve = new THREE.CatmullRomCurve3(p3, true, "centripetal");
      b.add(bead, new THREE.TubeGeometry(curve, 160, 0.0028, 6, true));
      // topuz
      b.add(gold, gsph(0.0115, [cx + s * 0.0, cy, zf + 0.0265], 18, 12));
    }
  }

  // kemerli camlı kapak
  const gx0 = -0.268,
    gx1 = 0.268,
    gy0 = 0.1625,
    gy1 = 0.4175;
  const fs = new THREE.Shape(rrect(gx0, gx1, gy0, gy1, 0.004, 2));
  const side = 0.035,
    mul = 0.016;
  const aw = (gx1 - gx0 - 2 * side - 4 * mul) / 5;
  const ar = aw / 2;
  const ay0 = gy0 + 0.03,
    ay1 = gy1 - 0.03;
  const mullX: number[] = [];
  for (let i = 0; i < 5; i++) {
    const xl = gx0 + side + i * (aw + mul);
    const xr = xl + aw;
    if (i > 0) mullX.push(xl - mul / 2);
    const h = new THREE.Path();
    h.moveTo(xl, ay0);
    h.lineTo(xr, ay0);
    h.lineTo(xr, ay1 - ar);
    h.absarc(xl + ar, ay1 - ar, ar, 0, Math.PI, false);
    h.lineTo(xl, ay0);
    fs.holes.push(h);
  }
  const frameGeo = new THREE.ExtrudeGeometry(fs, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.0015,
    bevelSize: 0.0015,
    bevelSegments: 1,
    curveSegments: 16,
  });
  frameGeo.translate(0, 0, zf + 0.0075);
  b.add(paint, frameGeo);
  // cam ve iç fon
  b.add(inner, gb(gx1 - gx0 - 0.02, gy1 - gy0 - 0.02, 0.001, [0, (gy0 + gy1) / 2, zf + 0.0008], 0));
  b.add(glass, gb(gx1 - gx0 - 0.02, gy1 - gy0 - 0.02, 0.003, [0, (gy0 + gy1) / 2, zf + 0.004], 0, { meters: 0.096 }));
  // kemer araları torna babalar
  const spProf: P2[] = [
    [0, 0],
    [0.0085, 0],
    [0.0085, 0.012],
    [0.006, 0.018],
    [0.0085, 0.024],
    [0.0055, 0.032],
    [0.0045, 0.06],
    [0.0075, 0.075],
    [0.0045, 0.09],
    [0.0045, 0.12],
    [0.0075, 0.135],
    [0.0045, 0.15],
    [0.0085, 0.162],
    [0.0085, 0.174],
    [0, 0.174],
  ];
  for (const x of mullX) b.add(legMat, glathe(spProf, [x, ay0 + 0.006, zf + 0.0225], 14));

  // torna ayaklar
  const legProf: P2[] = [
    [0, 0],
    [0.014, 0],
    [0.016, 0.006],
    [0.02, 0.03],
    [0.027, 0.055],
    [0.026, 0.065],
    [0.017, 0.074],
    [0.015, 0.08],
    [0.024, 0.088],
    [0.017, 0.096],
    [0.025, 0.104],
    [0.019, 0.112],
    [0.027, 0.118],
    [0.027, 0.13],
    [0, 0.13],
  ];
  for (const [x, z] of [
    [-0.98, 0.1],
    [-0.98, -0.1],
    [0.98, 0.1],
    [0.98, -0.1],
    [0, 0.1],
    [0, -0.1],
  ] as P2[])
    b.add(legMat, glathe(legProf, [x, 0, z], 22));

  b.into(g);
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-5 · Makeup Trunk Çanta — 65 × 80 × 42 cm (kapalı)                  */
/* ------------------------------------------------------------------ */

/** Döşenebilir timsah desenli konyak deri: renk + normal haritası. */
function crocTextures() {
  const N = 512;
  const r = rng(51);
  const seeds: P2[] = [];
  for (let i = 0; i < 260; i++) seeds.push([r() * N, r() * N]);
  const tone = seeds.map(() => r());
  const hgt = new Float32Array(N * N);
  const cell = new Int16Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let d1 = 1e9,
        d2 = 1e9,
        i1 = 0;
      for (let i = 0; i < seeds.length; i++) {
        let dx = Math.abs(x - seeds[i][0]);
        let dy = Math.abs(y - seeds[i][1]);
        if (dx > N / 2) dx = N - dx;
        if (dy > N / 2) dy = N - dy;
        const d = dx * dx + dy * dy;
        if (d < d1) {
          d2 = d1;
          d1 = d;
          i1 = i;
        } else if (d < d2) d2 = d;
      }
      const e = Math.sqrt(d2) - Math.sqrt(d1); // kenar uzaklığı
      hgt[y * N + x] = Math.min(1, e / 5);
      cell[y * N + x] = i1;
    }
  }
  const color = canvasTexture(N, N, (ctx) => {
    const img = ctx.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
      const h = hgt[i];
      const t = tone[cell[i]];
      const k = 0.5 + 0.5 * Math.sqrt(h); // çatlaklar koyu
      const rr = (82 + t * 28) * k + 20 * h;
      const gg = (50 + t * 16) * k + 12 * h;
      const bb = (32 + t * 8) * k + 6 * h;
      img.data[i * 4] = rr;
      img.data[i * 4 + 1] = gg;
      img.data[i * 4 + 2] = bb;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  });
  const normal = canvasTexture(N, N, (ctx) => {
    const img = ctx.createImageData(N, N);
    const H = (x: number, y: number) => hgt[((y + N) % N) * N + ((x + N) % N)];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dx = (H(x + 1, y) - H(x - 1, y)) * 2.2;
        const dy = (H(x, y + 1) - H(x, y - 1)) * 2.2;
        const l = Math.hypot(dx, dy, 1);
        const i = (y * N + x) * 4;
        img.data[i] = (-dx / l) * 127 + 128;
        img.data[i + 1] = (dy / l) * 127 + 128;
        img.data[i + 2] = (1 / l) * 127 + 128;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });
  return { color: jpeg(color), normal: jpeg(normal, false) };
}

/**
 * Valiz biçimli makyaj sandığı, kapalı hâliyle: timsah desenli konyak deri
 * gövde ve kapak, koyu deri kenar bantları ve köşe koruyucular, ön yüzde iki
 * dikey kayış, deri sap ve pirinç kilitler; siyah metal firkete ayaklar.
 */
function buildTrunk() {
  const g = new THREE.Group();
  g.name = "VC-5 Makeup Trunk Çanta";

  const croc = crocTextures();
  const leather = std({
    name: "Timsah desen deri",
    map: croc.color,
    normalMap: croc.normal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.48,
    metalness: 0,
  });
  const dark = std({ name: "Koyu deri", color: 0x5b2f17, roughness: 0.42 });
  const seam = std({ name: "Derz", color: 0x1c0f08, roughness: 0.9 });
  const brass = std({ name: "Pirinç", color: 0xcaa560, metalness: 0.65, roughness: 0.3 });
  const steel = std({ name: "Siyah metal", color: 0x161616, metalness: 0.7, roughness: 0.38 });
  const b = new Bag();

  const W = 0.645,
    z0 = -0.2,
    z1 = 0.18;
  const Dc = z1 - z0,
    zc = (z0 + z1) / 2;
  const yB0 = 0.5,
    yB1 = 0.698,
    yL0 = 0.702,
    yL1 = 0.8;
  const uv: UVOpts = { meters: 0.2 };

  // gövde ve kapak
  b.add(leather, gb(W - 0.004, yB1 - yB0, Dc, [0, (yB0 + yB1) / 2, zc], 0.016, uv));
  b.add(leather, gb(W - 0.004, yL1 - yL0 - 0.002, Dc, [0, (yL0 + yL1) / 2 - 0.001, zc], 0.016, { meters: 0.2, ou: 0.37, ov: 0.21 }));
  b.add(seam, gb(W - 0.02, 0.006, Dc - 0.016, [0, 0.7, zc], 0));
  // kenar bantları (piping)
  for (const [y, h] of [
    [0.693, 0.011],
    [0.707, 0.011],
    [0.506, 0.012],
  ] as P2[])
    b.add(dark, gb(W, h, Dc + 0.004, [0, y, zc], 0.005));
  // kapak üst bandı: üst yüze taşmasın diye biraz içte
  b.add(dark, gb(W, 0.012, Dc + 0.004, [0, yL1 - 0.008, zc], 0.005));
  // köşe koruyucular
  for (const sx of [-1, 1])
    for (const zz of [z0 + 0.018, z1 - 0.018])
      for (const y of [yB0 + 0.022, yL1 - 0.022])
        b.add(dark, gb(0.045, 0.044, 0.045, [sx * (W / 2 - 0.0205), y, zz], 0.014));
  // dikey kayışlar (ön ve kapak üzerinden arkaya)
  for (const sx of [-1, 1]) {
    const x = sx * 0.135;
    b.add(dark, gb(0.032, yL1 - yB0 - 0.02, 0.005, [x, (yB0 + yL1) / 2, z1 + 0.0015], 0.002));
    b.add(dark, gb(0.032, 0.005, Dc - 0.03, [x, yL1 + 0.0005 - 0.003, zc], 0.002));
    b.add(brass, gb(0.04, 0.008, 0.006, [x, 0.56, z1 + 0.004], 0.002));
  }
  // kilitler
  for (const sx of [-1, 1]) {
    const x = sx * 0.245;
    b.add(brass, gb(0.052, 0.04, 0.006, [x, 0.665, z1 + 0.003], 0.002));
    b.add(brass, gb(0.036, 0.032, 0.006, [x, 0.712, z1 + 0.003], 0.002));
    b.add(brass, gb(0.014, 0.03, 0.006, [x, 0.692, z1 + 0.008], 0.002));
    // asma kilit plakası
    b.add(brass, gb(0.012, 0.03, 0.004, [x + sx * 0.012, 0.627, z1 + 0.006], 0.001));
  }
  // sap
  const hz = z1 + 0.022;
  const handleCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.08, 0.668, z1 + 0.012),
      new THREE.Vector3(-0.078, 0.645, hz),
      new THREE.Vector3(-0.05, 0.628, hz),
      new THREE.Vector3(0, 0.624, hz),
      new THREE.Vector3(0.05, 0.628, hz),
      new THREE.Vector3(0.078, 0.645, hz),
      new THREE.Vector3(0.08, 0.668, z1 + 0.012),
    ],
    false,
    "centripetal",
  );
  const hg = new THREE.TubeGeometry(handleCurve, 40, 0.011, 10, false);
  hg.scale(1, 1, 1);
  b.add(dark, hg);
  for (const sx of [-1, 1]) b.add(brass, gb(0.032, 0.022, 0.02, [sx * 0.08, 0.668, z1 + 0.01], 0.004));

  // firkete ayaklar
  const legs: Geo[] = [];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x0 = sx * 0.235,
        zz = zc + sz * 0.12;
      const bx = x0 + sx * 0.03,
        bz = zz + sz * 0.035;
      const ry = 0.006;
      const path = new THREE.CurvePath<THREE.Vector3>();
      const tA = new THREE.Vector3(x0 - 0.045, yB0 - 0.004, zz);
      const tB = new THREE.Vector3(x0 + 0.045, yB0 - 0.004, zz);
      const p1 = new THREE.Vector3(bx - 0.012, 0.03, bz);
      const p2 = new THREE.Vector3(bx + 0.012, 0.03, bz);
      path.add(new THREE.LineCurve3(tA, p1));
      path.add(new THREE.QuadraticBezierCurve3(p1, new THREE.Vector3(bx, -0.024, bz), p2));
      path.add(new THREE.LineCurve3(p2, tB));
      legs.push(new THREE.TubeGeometry(path, 60, ry, 8, false));
      legs.push(gb(0.11, 0.004, 0.04, [x0, yB0 - 0.002, zz], 0));
    }
  b.add(steel, ...legs);

  b.into(g);
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-15 · Işıklı Makyaj Masası — 120 × 160 (masa 78) × 45 cm            */
/* ------------------------------------------------------------------ */

/**
 * Beyaz MDFLam: iki yanda beşer çekmeceli keson, ortada geniş çekmece,
 * kaide + kare ayaklar, aynalı bölmeli tabla üstünde cam. Arkada beyaz
 * çerçeveli ayna; üst kenarda 5, yanlarda ikişer küre ampul (toplam 9).
 */
function buildIsikli() {
  const g = new THREE.Group();
  g.name = "VC-15 Işıklı Makyaj Masası";

  const white = std({ name: "Beyaz MDFLam", color: 0xf2f0ec, roughness: 0.5 });
  const shade = std({ name: "Derz", color: 0x9c9893, roughness: 0.9 });
  const mirror = std({ name: "Ayna", color: 0xd6dfe3, metalness: 0.45, roughness: 0.06 });
  const chrome = std({ name: "Krom", color: 0xeeeeee, metalness: 0.7, roughness: 0.15 });
  const crystal = std({
    name: "Kristal",
    color: 0xeef4f8,
    metalness: 0.2,
    roughness: 0.04,
    transparent: true,
    opacity: 0.75,
  });
  const glass = std({
    name: "Cam tabla",
    color: 0xcfe6e0,
    metalness: 0.1,
    roughness: 0.04,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const bulb = std({
    name: "Ampul",
    color: 0xfff6e8,
    emissive: 0xffe9c8,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const b = new Bag();

  const zb = -0.225,
    zf = 0.185;
  const knob = (x: number, y: number) => {
    b.add(chrome, gcyl(0.0065, 0.0075, 0.008, [x, y, 0.2 + 0.004], "z", 14));
    const k = new THREE.IcosahedronGeometry(0.0115, 1);
    k.translate(x, y, 0.2 + 0.008 + 0.0105);
    b.add(crystal, k);
  };
  const front = (x0: number, x1: number, y0: number, y1: number) => {
    b.add(white, gb(x1 - x0 - 0.003, y1 - y0 - 0.003, 0.015, [(x0 + x1) / 2, (y0 + y1) / 2, 0.1925], 0.002));
    knob((x0 + x1) / 2, (y0 + y1) / 2);
  };

  // kesonlar
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -0.6 : 0.29,
      x1 = x0 + 0.31,
      cx = (x0 + x1) / 2;
    b.add(white, gb(0.31, 0.655, zf - zb, [cx, 0.4375, (zf + zb) / 2], 0.002));
    b.add(shade, gb(0.3, 0.65, 0.002, [cx, 0.4375, zf + 0.001], 0));
    const h = 0.655 / 5;
    for (let i = 0; i < 5; i++) front(x0, x1, 0.11 + i * h, 0.11 + (i + 1) * h);
    // kaide ve ayaklar
    b.add(white, gb(0.31, 0.025, 0.43, [cx, 0.0975, -0.01], 0.003));
    for (const fx of [-1, 1]) for (const fz of [-0.182, 0.162]) b.add(white, gb(0.055, 0.085, 0.055, [cx + fx * 0.122, 0.0425, fz], 0.003));
  }
  // orta çekmece ve diz boşluğu arka paneli
  b.add(white, gb(0.58, 0.14, zf - zb, [0, 0.695, (zf + zb) / 2], 0.002));
  b.add(shade, gb(0.578, 0.115, 0.002, [0, 0.7055, zf + 0.001], 0));
  front(-0.29, 0.29, 0.648, 0.765);
  b.add(white, gb(0.58, 0.515, 0.018, [0, 0.3675, -0.214], 0.002));

  // aynalı bölmeli tabla + cam
  b.add(white, gb(1.2, 0.012, 0.44, [0, 0.759, -0.005], 0.002));
  b.add(mirror, gb(1.17, 0.001, 0.41, [0, 0.7655, -0.005], 0));
  for (const x of [-0.29, 0.29]) b.add(white, gb(0.02, 0.003, 0.41, [x, 0.7665, -0.005], 0));
  for (const x of [-0.59, 0.59]) b.add(white, gb(0.012, 0.003, 0.44, [x, 0.7665, -0.005], 0));
  b.add(white, gb(1.2, 0.003, 0.012, [0, 0.7665, 0.209], 0));
  b.add(white, gb(1.2, 0.003, 0.012, [0, 0.7665, -0.219], 0));
  b.add(glass, gb(1.2, 0.0125, 0.44, [0, 0.77375, -0.005], 0.002));

  // ayna çerçevesi (0.96 × 0.82), tabla üstünde arkada
  const fy0 = 0.78,
    fy1 = 1.6,
    fw = 0.96,
    fd = 0.035;
  const fz = zb + fd / 2;
  b.add(white, gb(fw, fy1 - fy0, fd, [0, (fy0 + fy1) / 2, fz], 0.006));
  const side = 0.095,
    top = 0.095,
    bot = 0.06;
  b.add(mirror, gb(fw - 2 * side, fy1 - fy0 - top - bot, 0.004, [0, fy0 + bot + (fy1 - fy0 - top - bot) / 2, zb + fd + 0.001], 0));
  const zF = zb + fd;
  const bulbAt = (x: number, y: number) => {
    b.add(chrome, gcyl(0.017, 0.019, 0.012, [x, y, zF + 0.006], "z", 18));
    b.add(bulb, gsph(0.031, [x, y, zF + 0.012 + 0.026], 20, 14));
  };
  const by = fy1 - top / 2;
  for (const x of [-0.4325, -0.216, 0, 0.216, 0.4325]) bulbAt(x, by);
  for (const s of [-1, 1]) for (const y of [1.345, 1.145]) bulbAt(s * 0.4325, y);

  b.into(g);
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-27 · Glamora Işıklı Makyaj Masası — 150 × 76 (masa) × 50 cm        */
/* ------------------------------------------------------------------ */

/**
 * Krem lake: solda kızak metal ayaklı, yivli kuşaklı ve füme cam tablalı
 * masa; sağ ucu alçak kesonun üstüne oturur. Keson: nervürlü füme cam kapak
 * (içi sıcak ışıklı), üç yivli çekmece, yuvarlatılmış ön köşeler, koyu baza.
 * Tabla üstünde LED halkalı yuvarlak ayna.
 */
function buildGlamora() {
  const g = new THREE.Group();
  g.name = "VC-27 Glamora Işıklı Makyaj Masası";

  const cream = std({ name: "Krem lake", color: 0xebe2d8, roughness: 0.42 });
  const metal = std({ name: "Füme metal", color: 0x3b3936, metalness: 0.75, roughness: 0.35 });
  const plinth = std({ name: "Koyu baza", color: 0x55524f, roughness: 0.5, metalness: 0.2 });
  const smoke = std({
    name: "Füme cam",
    color: 0x8c8178,
    metalness: 0.2,
    roughness: 0.05,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const reeded = std({
    name: "Nervürlü cam",
    color: 0x8f8172,
    metalness: 0.15,
    roughness: 0.06,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    normalMap: fluteNormal(6, 1.3),
  });
  const glow = std({
    name: "Vitrin ışığı",
    color: 0xc9a27a,
    emissive: 0xffa24a,
    emissiveIntensity: 0.45,
    roughness: 0.7,
  });
  const mirror = std({ name: "Ayna", color: 0xd6dfe3, metalness: 0.45, roughness: 0.06 });
  const led = std({ name: "LED", color: 0xffffff, emissive: 0xfff3e2, emissiveIntensity: 2.2, roughness: 0.3 });
  const b = new Bag();

  /* --- masa --- */
  const dx0 = -0.75,
    dx1 = 0.4;
  b.add(cream, planSlab(dx0 + 0.005, dx1 - 0.005, -0.245, 0.245, [0.01, 0.05, 0.05, 0.01], 0.635, 0.105));
  const pitch = 0.022;
  for (let x = -0.7; x <= 0.342; x += pitch) b.add(cream, gflute(0.0088, 0.084, [x, 0.6875, 0.2415], true, 8));
  b.add(metal, planSlab(dx0, dx1, -0.25, 0.25, 0.03, 0.74, 0.014, 0.003));
  b.add(smoke, planSlab(dx0 + 0.012, dx1 - 0.012, -0.238, 0.238, 0.022, 0.749, 0.011, 0.002));

  // kızak ayak
  const lx = -0.71,
    r = 0.011;
  const sled = new THREE.CurvePath<THREE.Vector3>();
  const V = (z: number, y: number) => new THREE.Vector3(lx, y, z);
  sled.add(new THREE.LineCurve3(V(0.2, 0.636), V(0.2, 0.05)));
  sled.add(new THREE.QuadraticBezierCurve3(V(0.2, 0.05), V(0.2, r), V(0.16, r)));
  sled.add(new THREE.LineCurve3(V(0.16, r), V(-0.16, r)));
  sled.add(new THREE.QuadraticBezierCurve3(V(-0.16, r), V(-0.2, r), V(-0.2, 0.05)));
  sled.add(new THREE.LineCurve3(V(-0.2, 0.05), V(-0.2, 0.636)));
  b.add(metal, new THREE.TubeGeometry(sled, 90, r, 10, false));
  b.add(metal, gb(0.03, 0.006, 0.44, [lx, 0.632, 0], 0));

  /* --- keson --- */
  const cx0 = 0.11,
    cx1 = 0.75,
    cz0 = -0.25,
    zP = 0.185,
    zF = 0.2,
    rc = 0.045;
  b.add(plinth, planSlab(cx0 + 0.02, cx1 - 0.02, cz0 + 0.01, zF - 0.02, 0.03, 0, 0.035));
  const plan: P2[] = [
    [cx0, cz0],
    [cx1, cz0],
    [cx1, zF - rc],
    ...arcPts(cx1 - rc, zF - rc, rc, 0, Math.PI / 2, 10),
    [cx1 - rc, zP],
    [cx0 + rc, zP],
    ...arcPts(cx0 + rc, zF - rc, rc, Math.PI / 2, Math.PI, 10),
  ];
  b.add(cream, extrudeUp(planPts(plan), 0.035, 0.58));
  b.add(cream, planSlab(cx0 - 0.004, cx1 + 0.004, cz0 - 0.0, zF + 0.004, [0.01, 0.01, 0.05, 0.05], 0.615, 0.02, 0.004));

  // camlı kapak
  const gx0 = cx0 + rc + 0.002,
    gx1 = 0.42,
    y0 = 0.05,
    y1 = 0.6;
  const gcx = (gx0 + gx1) / 2,
    gcy = (y0 + y1) / 2;
  const fw = 0.018;
  b.add(glow, gb(gx1 - gx0 - 0.02, y1 - y0 - 0.02, 0.002, [gcx, gcy, zP + 0.0015], 0));
  for (const y of [0.24, 0.42]) b.add(metal, gb(gx1 - gx0 - 0.03, 0.006, 0.003, [gcx, y, zP + 0.003], 0));
  b.add(reeded, gb(gx1 - gx0 - 0.02, y1 - y0 - 0.02, 0.004, [gcx, gcy, zP + 0.006], 0, { meters: 0.09 }));
  b.add(metal, gb(gx1 - gx0, fw, 0.014, [gcx, y1 - fw / 2, zP + 0.007], 0.002));
  b.add(metal, gb(gx1 - gx0, fw, 0.014, [gcx, y0 + fw / 2, zP + 0.007], 0.002));
  b.add(metal, gb(fw, y1 - y0, 0.014, [gx0 + fw / 2, gcy, zP + 0.007], 0.002));
  b.add(metal, gb(fw, y1 - y0, 0.014, [gx1 - fw / 2, gcy, zP + 0.007], 0.002));

  // yivli çekmeceler
  const kx0 = 0.424,
    kx1 = cx1 - rc - 0.002;
  const kh = (y1 - y0) / 3;
  for (let i = 0; i < 3; i++) {
    const a = y0 + i * kh + 0.002,
      c = y0 + (i + 1) * kh - 0.002;
    const cx = (kx0 + kx1) / 2;
    b.add(cream, gb(kx1 - kx0, c - a, 0.013, [cx, (a + c) / 2, zP + 0.0065], 0.002));
    const p = 0.023;
    const n = Math.floor((kx1 - kx0) / p);
    const st = cx - ((n - 1) * p) / 2;
    for (let k = 0; k < n; k++) b.add(cream, gflute(0.0095, c - a - 0.006, [st + k * p, (a + c) / 2, zP + 0.012], true, 8));
    b.add(metal, gb(0.045, 0.006, 0.02, [cx, c - 0.004, zF + 0.006], 0));
  }

  /* --- LED halkalı yuvarlak ayna --- */
  const mx = -0.16,
    mz = -0.1;
  b.add(metal, gb(0.15, 0.01, 0.075, [mx, 0.765, mz], 0.003));
  b.add(metal, gb(0.014, 0.034, 0.01, [mx, 0.787, mz], 0));
  const R = 0.155,
    cy = 1.12 - 0.165;
  const ring = new THREE.TorusGeometry(R, 0.01, 10, 72);
  ring.translate(mx, cy, mz);
  b.add(metal, ring);
  const ledRing = new THREE.TorusGeometry(R - 0.013, 0.0035, 6, 72);
  ledRing.translate(mx, cy, mz + 0.004);
  b.add(led, ledRing);
  b.add(mirror, gcyl(R - 0.008, R - 0.008, 0.004, [mx, cy, mz], "z", 64));

  b.into(g);
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-30 · Siena Makyaj Masası — 150 × 78 (masa) × 45 cm, ayna 40 × 50     */
/* ------------------------------------------------------------------ */

/**
 * Kiremit kırmızısı mat lake: solda 2 × 3 ince nervürlü çekmeceli modül
 * (sütunlar arasında koyu açıklık), sağda kalın yan panelli masa ve iki
 * nervürlü çekmece. Tablalarda arka ve yanlarda yükseltilmiş kenar.
 * Tabla üstünde organik biçimli kalın çerçeveli ayna (40 × 50 cm).
 */
function buildSiena() {
  const g = new THREE.Group();
  g.name = "VC-30 Siena Makyaj Masası";

  const fl = fluteNormal(8, 0.9);
  const red = std({ name: "Kiremit lake", color: 0x8f463c, roughness: 0.7 });
  const redF = std({ name: "Kiremit nervür", color: 0x8f463c, roughness: 0.7, normalMap: fl });
  const shadow = std({ name: "Derz", color: 0x2a0f0b, roughness: 0.95 });
  const mirror = std({ name: "Ayna", color: 0xd6dfe3, metalness: 0.45, roughness: 0.06 });
  const b = new Bag();
  const fuv: UVOpts = { meters: 0.052 };

  /* --- sol modül --- */
  const mx0 = -0.75,
    mx1 = -0.24;
  for (const x of [mx0 + 0.009, mx1 - 0.009]) b.add(red, gb(0.018, 0.78, 0.45, [x, 0.39, 0], 0.008));
  const iw = mx1 - mx0 - 0.036,
    mcx = (mx0 + mx1) / 2;
  b.add(red, gb(iw, 0.02, 0.45, [mcx, 0.75, 0], 0.002));
  b.add(red, gb(iw, 0.02, 0.012, [mcx, 0.77, -0.219], 0.002));
  b.add(red, gb(iw, 0.73, 0.4, [mcx, 0.375, -0.025], 0.002));
  b.add(shadow, gb(0.024, 0.735, 0.004, [mcx, 0.376, 0.177], 0));
  const colW = (iw - 0.024) / 2;
  for (const s of [-1, 1]) {
    const cx = mcx + s * (0.012 + colW / 2);
    for (let i = 0; i < 3; i++) {
      const y0 = 0.012 + i * 0.244,
        y1 = y0 + 0.24;
      b.add(redF, gb(colW - 0.003, y1 - y0, 0.03, [cx, (y0 + y1) / 2, 0.21], 0.002, fuv));
    }
  }

  /* --- masa --- */
  const tx0 = -0.23,
    tx1 = 0.75;
  for (const x of [tx0 + 0.0125, tx1 - 0.0125]) b.add(red, gb(0.025, 0.78, 0.45, [x, 0.39, 0], 0.009));
  const tw = tx1 - tx0 - 0.05,
    tcx = (tx0 + tx1) / 2;
  b.add(red, gb(tw, 0.025, 0.45, [tcx, 0.7475, 0], 0.002));
  b.add(red, gb(tw, 0.02, 0.012, [tcx, 0.77, -0.219], 0.002));
  b.add(red, gb(tw, 0.135, 0.4, [tcx, 0.6675, -0.025], 0.002));
  b.add(shadow, gb(0.02, 0.13, 0.004, [tcx, 0.667, 0.177], 0));
  const dw = (tw - 0.02) / 2;
  for (const s of [-1, 1]) {
    const cx = tcx + s * (0.01 + dw / 2);
    b.add(redF, gb(dw - 0.003, 0.131, 0.028, [cx, 0.6675, 0.211], 0.002, fuv));
  }

  /* --- organik ayna (40 × 50) --- */
  const ctrl: P2[] = [
    [-0.15, 1.0],
    [0.45, 0.88],
    [0.62, 0.45],
    [1.0, 0.02],
    [0.85, -0.62],
    [0.2, -1.0],
    [-0.6, -0.78],
    [-1.0, 0.0],
    [-0.86, 0.68],
  ];
  const cr = new THREE.CatmullRomCurve3(
    ctrl.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    true,
    "centripetal",
  );
  const raw = cr.getPoints(96);
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const p of raw) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const bev = 0.005;
  const MW = 0.4 - 2 * bev,
    MH = 0.5 - 2 * bev;
  // inset: çerçeve genişliği kadar içeri (x ve y ayrı ölçeklenir)
  const pos = (inset: number) =>
    raw.slice(0, -1).map((p) => {
      const ux = ((p.x - minX) / (maxX - minX) - 0.5) * (MW - 2 * inset);
      const uy = ((p.y - minY) / (maxY - minY) - 0.5) * (MH - 2 * inset);
      return new THREE.Vector2(ux, uy);
    });
  const ax = 0.21,
    az = -0.1,
    ay = 0.772 + 0.25;
  const outer = new THREE.Shape(pos(0));
  outer.holes.push(new THREE.Path(pos(0.032)));
  const fg = new THREE.ExtrudeGeometry(outer, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 3,
    curveSegments: 4,
  });
  fg.translate(ax, ay, az - 0.012);
  b.add(red, fg);
  const mg = new THREE.ShapeGeometry(new THREE.Shape(pos(0.03)));
  mg.translate(ax, ay, az + 0.004);
  b.add(mirror, mg);
  const backG = new THREE.ShapeGeometry(new THREE.Shape(pos(0.03)));
  backG.rotateY(Math.PI);
  backG.translate(ax, ay, az - 0.004);
  b.add(red, backG);
  b.add(red, gb(0.13, 0.012, 0.085, [ax, 0.766, az], 0.004));

  b.into(g);
  return g;
}

export const builders: Record<string, (tx: TexSet) => THREE.Group> = {
  "viola-konsol": buildViola,
  "navi-konsol": buildNavi,
  "aura-klasik-tv-konsolu": buildAura,
  "makeup-trunk-canta": buildTrunk,
  "isikli-makyaj-masasi": buildIsikli,
  "glamora-isikli-makyaj-masasi": buildGlamora,
  "siena-makyaj-masasi": buildSiena,
};
