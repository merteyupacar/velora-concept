/**
 * Grup: art-bench — kabartmalı lake tablolar ve bench + ayna setleri.
 * Ölçüler metre; orijin taban merkezinde (y = 0 zemin); ön yüz +Z.
 *
 * Tablolar: gerçek 3B kabartma — yoğun bir ızgara (dikdörtgen ya da kutupsal
 * disk) bir yükseklik fonksiyonuyla +Z yönünde ötelenir; kenarlara dik bir
 * etek ve düz bir arka yüz eklenir. Lake parlaklığı için clearcoat'lu
 * MeshPhysicalMaterial kullanılır.
 */
import { THREE, canvasTexture, imgTex, projectUV, rng, std, type TexSet } from "../kit";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/* ------------------------------------------------------------------ */
/* Ortak yardımcılar                                                   */
/* ------------------------------------------------------------------ */

type HeightFn = (x: number, y: number) => number;

const smooth = (a: number, b: number, t: number) => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const frac = (t: number) => t - Math.floor(t);

/** Lake (parlak) malzeme: clearcoat ile ışıkta belirgin yansıma. */
function lacquer(name: string, color: number, roughness: number, clearcoat = 1, extra: THREE.MeshPhysicalMaterialParameters = {}) {
  return new THREE.MeshPhysicalMaterial({
    name,
    color,
    roughness,
    metalness: 0,
    clearcoat,
    clearcoatRoughness: 0.06,
    ...extra,
  });
}

/** Kenar eteği: üstteki kabartma kenarından arka düzleme (z = 0) inen şerit. */
function skirt(top: THREE.Vector3[], normals: THREE.Vector3[], closed: boolean, uvScale = 0) {
  const n = top.length;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  let run = 0;
  for (let k = 0; k < n; k++) {
    if (k > 0) run += top[k].distanceTo(top[k - 1]);
    const p = top[k];
    const m = normals[k];
    pos.push(p.x, p.y, p.z, p.x, p.y, 0);
    nor.push(m.x, m.y, 0, m.x, m.y, 0);
    if (uvScale) uv.push(run / uvScale, p.z / uvScale, run / uvScale, 0);
  }
  // sarım yönünü ilk dörtgene göre belirle
  const a = top[0];
  const b = top[1];
  const e1 = new THREE.Vector3(a.x, a.y, 0).sub(a);
  const e2 = new THREE.Vector3(b.x, b.y, 0).sub(a);
  const flip = e1.cross(e2).dot(normals[0]) < 0;
  const idx: number[] = [];
  const segs = closed ? n : n - 1;
  for (let k = 0; k < segs; k++) {
    const k2 = (k + 1) % n;
    const t0 = k * 2,
      b0 = k * 2 + 1,
      t1 = k2 * 2,
      b1 = k2 * 2 + 1;
    if (!flip) idx.push(t0, b0, b1, t0, b1, t1);
    else idx.push(t0, b1, b0, t0, t1, b1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  if (uvScale) g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Dikdörtgen kabartma pano: ön yüz ızgarası + 4 etek + arka. z: 0 (arka) → f (ön). */
function reliefRect(W: number, H: number, nx: number, ny: number, f: HeightFn, mat: THREE.Material, uvScale = 0) {
  const g = new THREE.Group();
  const face = new THREE.PlaneGeometry(W, H, nx, ny);
  const p = face.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, f(p.getX(i), p.getY(i)));
  if (uvScale) {
    const uv = face.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / uvScale, p.getY(i) / uvScale);
  } else face.deleteAttribute("uv");
  face.computeVertexNormals();
  g.add(new THREE.Mesh(face, mat));

  const V = (ix: number, iy: number) => {
    const i = iy * (nx + 1) + ix;
    return new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
  };
  const sides: [THREE.Vector3[], THREE.Vector3][] = [
    [Array.from({ length: nx + 1 }, (_, i) => V(i, 0)), new THREE.Vector3(0, 1, 0)],
    [Array.from({ length: nx + 1 }, (_, i) => V(i, ny)), new THREE.Vector3(0, -1, 0)],
    [Array.from({ length: ny + 1 }, (_, i) => V(0, i)), new THREE.Vector3(-1, 0, 0)],
    [Array.from({ length: ny + 1 }, (_, i) => V(nx, i)), new THREE.Vector3(1, 0, 0)],
  ];
  for (const [pts, nrm] of sides) g.add(new THREE.Mesh(skirt(pts, pts.map(() => nrm), false, uvScale), mat));

  const back = new THREE.PlaneGeometry(W, H);
  back.rotateY(Math.PI);
  if (!uvScale) back.deleteAttribute("uv");
  g.add(new THREE.Mesh(back, mat));
  return g;
}

/** Yuvarlak kabartma pano: kutupsal ızgara (NR halka × S dilim) + etek + arka. */
function reliefDisk(R: number, NR: number, S: number, f: HeightFn, mat: THREE.Material, uvScale = 0) {
  const g = new THREE.Group();
  const pos: number[] = [];
  const uv: number[] = [];
  const push = (x: number, y: number) => {
    pos.push(x, y, f(x, y));
    if (uvScale) uv.push(x / uvScale, y / uvScale);
  };
  push(0, 0);
  for (let i = 1; i <= NR; i++) {
    const r = (R * i) / NR;
    for (let j = 0; j < S; j++) {
      const a = (2 * Math.PI * j) / S;
      push(r * Math.cos(a), r * Math.sin(a));
    }
  }
  const v = (i: number, j: number) => 1 + (i - 1) * S + (j % S);
  const idx: number[] = [];
  for (let j = 0; j < S; j++) idx.push(0, v(1, j), v(1, j + 1));
  for (let i = 1; i < NR; i++) {
    for (let j = 0; j < S; j++) {
      const a = v(i, j),
        b = v(i, j + 1),
        c = v(i + 1, j),
        d = v(i + 1, j + 1);
      idx.push(a, c, d, a, d, b);
    }
  }
  const face = new THREE.BufferGeometry();
  face.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  if (uvScale) face.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  face.setIndex(idx);
  face.computeVertexNormals();
  g.add(new THREE.Mesh(face, mat));

  const rim: THREE.Vector3[] = [];
  const rimN: THREE.Vector3[] = [];
  for (let j = 0; j < S; j++) {
    const k = v(NR, j) * 3;
    rim.push(new THREE.Vector3(pos[k], pos[k + 1], pos[k + 2]));
    const a = (2 * Math.PI * j) / S;
    rimN.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0));
  }
  g.add(new THREE.Mesh(skirt(rim, rimN, true, uvScale), mat));

  const back = new THREE.CircleGeometry(R, S);
  back.rotateY(Math.PI);
  if (!uvScale) back.deleteAttribute("uv");
  g.add(new THREE.Mesh(back, mat));
  return g;
}

/** Normal haritası: kırışık kâğıt / alçı dokusu (yükseklikten Sobel ile). */
function crinkleNormal(size: number, seed: number, strength: number) {
  const r = rng(seed);
  const hc = document.createElement("canvas");
  hc.width = hc.height = size;
  const h = hc.getContext("2d")!;
  h.fillStyle = "#808080";
  h.fillRect(0, 0, size, size);
  // rastgele kırık çizgiler (her kopyası kenarlara sarılır → döşenebilir)
  for (let i = 0; i < 900; i++) {
    let x = r() * size,
      y = r() * size;
    let a = r() * Math.PI * 2;
    const c = r() < 0.5 ? 60 + r() * 50 : 160 + r() * 60;
    h.strokeStyle = `rgba(${c | 0},${c | 0},${c | 0},0.55)`;
    h.lineWidth = 1 + r() * 2.2;
    const segs = 3 + ((r() * 5) | 0);
    const path: [number, number][] = [[x, y]];
    for (let s = 0; s < segs; s++) {
      a += (r() - 0.5) * 1.6;
      const L = 6 + r() * 18;
      x += Math.cos(a) * L;
      y += Math.sin(a) * L;
      path.push([x, y]);
    }
    for (const ox of [-size, 0, size])
      for (const oy of [-size, 0, size]) {
        h.beginPath();
        path.forEach(([px, py], k) => (k ? h.lineTo(px + ox, py + oy) : h.moveTo(px + ox, py + oy)));
        h.stroke();
      }
  }
  const src = h.getImageData(0, 0, size, size).data;
  const H = (x: number, y: number) => src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  const t = canvasTexture(size, size, (ctx) => {
    const out = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
        const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
        const l = Math.hypot(dx, dy, 1);
        const o = (y * size + x) * 4;
        out.data[o] = (-dx / l) * 127 + 128;
        out.data[o + 1] = (dy / l) * 127 + 128;
        out.data[o + 2] = (1 / l) * 127 + 128;
        out.data[o + 3] = 255;
      }
    ctx.putImageData(out, 0, 0);
  });
  t.colorSpace = THREE.NoColorSpace;
  t.userData.mimeType = "image/jpeg";
  return t;
}

/** Krem bukle kumaş: kabartma desenli, hafif benekli. */
function boucleTexture(seed: number, base: [number, number, number]) {
  const t = canvasTexture(512, 512, (ctx, w, h) => {
    const r = rng(seed);
    ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
    ctx.fillRect(0, 0, w, h);
    // ilmek benekleri
    for (let i = 0; i < 26000; i++) {
      const j = (r() - 0.5) * 46;
      ctx.fillStyle = `rgba(${(base[0] + j) | 0},${(base[1] + j) | 0},${(base[2] + j * 0.9) | 0},0.7)`;
      ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    // jakar kabartma kıvrımları (açık ton + gölge)
    for (let i = 0; i < 160; i++) {
      let x = r() * w,
        y = r() * h;
      let a = r() * Math.PI * 2;
      const pts: [number, number][] = [[x, y]];
      for (let s = 0; s < 7; s++) {
        a += (r() - 0.5) * 1.8;
        x += Math.cos(a) * 9;
        y += Math.sin(a) * 9;
        pts.push([x, y]);
      }
      for (const [col, off] of [
        ["rgba(90,70,50,0.28)", 1.5],
        ["rgba(255,248,236,0.45)", 0],
      ] as [string, number][]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.2;
        for (const ox of [-w, 0, w])
          for (const oy of [-h, 0, h]) {
            ctx.beginPath();
            pts.forEach(([px, py], k) => (k ? ctx.lineTo(px + ox + off, py + oy + off) : ctx.moveTo(px + ox + off, py + oy + off)));
            ctx.stroke();
          }
      }
    }
  });
  t.userData.mimeType = "image/jpeg";
  return t;
}

/** Bukle kumaş: renk deseni + küçük prosedürel ilmek normal haritası (boyut bütçesi için). */
function fabricMat(name: string, seed: number, base: [number, number, number]) {
  return std({
    name,
    map: boucleTexture(seed, base),
    normalMap: crinkleNormal(256, seed + 7, 3),
    normalScale: new THREE.Vector2(1, 1),
    roughness: 0.96,
    metalness: 0,
  });
}

/**
 * Ceviz: fotoğraf dokusu + normal haritası. Pürüzlülük haritası GLB bütçesi
 * (≤ 1,3 MB) için bırakıldı; sabit pürüzlülük kullanılır.
 */
function walnut(name: string, tx: TexSet, color: number, roughness: number) {
  return std({
    name,
    color,
    map: imgTex(tx.walnut_diff, true),
    normalMap: imgTex(tx.walnut_nor, false),
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness,
    metalness: 0,
  });
}

const mirrorGlass = () => std({ name: "Ayna", color: 0xdfe3e6, metalness: 1, roughness: 0.05 });

/**
 * Extrude çıktısını indeksli ve yumuşak normalli hale getirir (kenarlar
 * pahlı olduğu için doğru) ve metre ölçekli kutu UV'si verir → çok daha küçük GLB.
 */
function compact(geo: THREE.BufferGeometry, uv?: Parameters<typeof projectUV>[1]) {
  geo.deleteAttribute("normal");
  geo.deleteAttribute("uv");
  const m = mergeVertices(geo, 1e-5);
  m.computeVertexNormals();
  if (uv) {
    m.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(m.attributes.position.count * 2), 2));
    projectUV(m, uv);
  }
  return m;
}

/** Grubu X/Z'de ortala ve tabanı y = 0'a oturt. */
function settle(g: THREE.Group) {
  g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g, true);
  const c = b.getCenter(new THREE.Vector3());
  for (const ch of g.children) {
    ch.position.x -= c.x;
    ch.position.z -= c.z;
    ch.position.y -= b.min.y;
  }
  return g;
}

/** Yuvarlatılmış dikdörtgen plan (XZ) şekli. */
function roundRectShape(w: number, d: number, r: number) {
  const s = new THREE.Shape();
  const x = w / 2,
    y = d / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r);
  s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y);
  s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r);
  s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Plan şeklini dikey (Y) yönde kalınlık vererek, yumuşak kenarlı çıkarır. y: 0 → h. */
function slab(shape: THREE.Shape, h: number, bevel: number, bevelSegs = 3, curveSegs = 10) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h - 2 * bevel,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: bevelSegs,
    curveSegments: curveSegs,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  return geo;
}

/* ------------------------------------------------------------------ */
/* VC-8 · Magma Tablo — 120 × 60 × 4 cm                                */
/* ------------------------------------------------------------------ */

/**
 * Kırmızı lake, lav akışı gibi kıvrılan sırtlar. Sırtlar, girdaplarla
 * bükülmüş bir skaler alanın eş-değer çizgileridir: sol altta küçük girdap,
 * ortada sıkışma noktası, sağda dikey oval "göz" etrafında halkalar.
 */
export function buildMagma() {
  const W = 1.2,
    H = 0.6,
    D = 0.04;
  const g = new THREE.Group();
  g.name = "VC-8 Magma Tablo";
  const mat = lacquer("Kırmızı lake", 0xd22a10, 0.14, 1);

  // Sırtlar = "lav tepeleri"nin eş-yükselti çizgileri. Her tepe (eliptik)
  // uzaklık alanıdır; yumuşak-min ile birleşince aralarında bir boyun
  // (sıkışma noktası) oluşur — fotoğraftaki orta noktadaki damla gibi.
  const smin = (a: number, b: number, k: number) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - (h * h * k) / 4;
  };
  const EYE: [number, number] = [0.45, -0.045]; // sağdaki dikey oval göz
  const WHIRL: [number, number] = [-0.3, -0.18]; // sol alttaki küçük girdap
  const DROP: [number, number] = [-0.01, 0.0]; // ortadaki damla
  const field = (x0: number, y0: number) => {
    // girdap merkezi çevresinde hafif dönme (spiral etkisi)
    let x = x0,
      y = y0;
    {
      const dx = x - WHIRL[0],
        dy = y - WHIRL[1];
      const a = 2.2 * Math.exp(-(dx * dx + dy * dy) / 0.02);
      x = WHIRL[0] + dx * Math.cos(a) - dy * Math.sin(a);
      y = WHIRL[1] + dx * Math.sin(a) + dy * Math.cos(a);
    }
    const dEye = Math.hypot((x - EYE[0]) * 1.25, (y - EYE[1]) * 0.62);
    const dWhirl = Math.hypot((x - WHIRL[0]) * 1.0, (y - WHIRL[1]) * 1.15) + 0.03;
    const dDrop = Math.hypot((x - DROP[0]) * 1.3, (y - DROP[1]) * 0.8) + 0.335;
    let d = smin(dEye, dWhirl, 0.12);
    d = smin(d, dDrop, 0.09);
    // akışa hafif dalgalanma
    return d + 0.012 * Math.sin(7 * x + 3 * y) + 0.008 * Math.sin(13 * y - 4 * x);
  };
  const lambda = 0.046;
  const f: HeightFn = (x, y) => {
    const phi = field(x, y);
    const c = 0.5 + 0.5 * Math.cos((2 * Math.PI * (phi - 0.035)) / lambda);
    let ridge = Math.pow(c, 0.6); // geniş yuvarlak sırt, dar oluk
    // göz ve girdap merkezlerinde pürüzsüz kubbe (oluklar söner)
    const e = Math.exp(-(((x - EYE[0]) / 0.045) ** 2 + ((y - EYE[1]) / 0.1) ** 2));
    const w = Math.exp(-(((x - WHIRL[0]) / 0.03) ** 2 + ((y - WHIRL[1]) / 0.028) ** 2));
    ridge = ridge * (1 - e) + e * (0.85 + 0.15 * e);
    ridge = ridge * (1 - w) + w * 0.8;
    // ortadaki damla: sırtın ucunda küçük parlak kabarcık
    const dr = Math.exp(-(((x - DROP[0]) / 0.022) ** 2 + ((y - DROP[1]) / 0.026) ** 2));
    ridge = ridge * (1 - dr) + dr * 0.95;
    // kenarlarda hafif düşüş
    const edge = smooth(0, 0.03, Math.min(W / 2 - Math.abs(x), H / 2 - Math.abs(y)));
    return 0.016 + (D - 0.016) * ridge * (0.55 + 0.45 * edge);
  };
  const relief = reliefRect(W, H, 240, 120, f, mat);
  relief.position.set(0, H / 2, -D / 2);
  g.add(relief);
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-34 · Merlot Tablo — Ø90 × 5 cm                                    */
/* ------------------------------------------------------------------ */

/**
 * Bordo lake, mat-saten; yatay akan kumaş kıvrımı gibi dalgalar. Profil
 * asimetrik (yavaş yükselir, hızlı düşer) → yandan ışıkta derin gölge.
 * Yüzeyde kırışık alçı dokusu normal haritası.
 */
export function buildMerlot() {
  const R = 0.45,
    D = 0.05;
  const g = new THREE.Group();
  g.name = "VC-34 Merlot Tablo";
  const nmap = crinkleNormal(512, 34, 2.2);
  const mat = lacquer("Bordo lake (saten)", 0x84303d, 0.52, 0.3, {
    normalMap: nmap,
    normalScale: new THREE.Vector2(0.7, 0.7),
  });
  mat.clearcoatRoughness = 0.4;
  const lambda = 0.1;
  const f: HeightFn = (x, y) => {
    const phi =
      y +
      0.045 * Math.sin(5.2 * x + 0.6) +
      0.025 * Math.sin(10.5 * x - 1.3 + 3 * y) +
      0.03 * Math.sin(3.1 * x + 7.5 * y) -
      0.08 * x;
    const s = frac(phi / lambda);
    const k = 0.72;
    const p = s < k ? Math.sin((Math.PI / 2) * (s / k)) : Math.cos((Math.PI / 2) * ((s - k) / (1 - k)));
    const amp = 0.65 + 0.35 * Math.sin(4.3 * x - 2.1 * y + 0.4);
    const dome = 1 - 0.35 * ((x * x + y * y) / (R * R));
    return 0.018 + (D - 0.018) * (0.1 + 0.9 * p * p * amp) * dome;
  };
  const relief = reliefDisk(R, 96, 256, f, mat, 0.22);
  relief.position.set(0, R, -D / 2);
  g.add(relief);
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-35 · Cabarnet Tablo — Ø100 × 5 cm                                 */
/* ------------------------------------------------------------------ */

/**
 * Parlak koyu bordo lake; merkezde S biçiminde kıvrılan, üst üste binmiş
 * katmanlı şeritler. Paralel şeritler merkez çevresinde dönen bir girdapla
 * bükülür; her şerit bir sonrakinin üstüne basamakla biner.
 */
export function buildCabarnet() {
  const R = 0.5,
    D = 0.05;
  const g = new THREE.Group();
  g.name = "VC-35 Cabarnet Tablo";
  const mat = lacquer("Bordo parlak lake", 0x7a121a, 0.13, 1);
  const lambda = 0.1;
  const beta = 0.75; // şerit yönü (dışta "\" doğrultusunda akar)
  const f: HeightFn = (x0, y0) => {
    const r = Math.hypot(x0, y0);
    const a = -2.0 * Math.exp(-(r * r) / (0.32 * 0.32));
    const c = Math.cos(a),
      s = Math.sin(a);
    const x = x0 * c - y0 * s,
      y = x0 * s + y0 * c;
    const t = x * Math.cos(beta) + y * Math.sin(beta) + 0.02 * Math.sin(9 * r);
    const u = frac(t / lambda);
    // katman: yavaş yükselen yuvarlak sırt, dik basamak
    const k = 0.66;
    const p = u < k ? Math.sin((Math.PI / 2) * (u / k)) ** 0.7 : 1 - smooth(k, 1, u);
    const dome = 1 - 0.4 * ((r * r) / (R * R));
    return 0.016 + (D - 0.016) * (0.12 + 0.88 * p) * dome;
  };
  const relief = reliefDisk(R, 104, 288, f, mat);
  relief.position.set(0, R, -D / 2);
  g.add(relief);
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-28 · Noma Aynalı Bench — bench 130×50×45, ayna 90×140             */
/* ------------------------------------------------------------------ */

/**
 * Ceviz tabla, iki ceviz küre ayak, bej jakar minder ve silindir yastık.
 * Arkada duvara asılı, organik (çakıl taşı) biçimli ceviz çerçeveli ayna;
 * alt kenarı fotoğraftaki gibi minder hizasında.
 */
export function buildNoma(tx: TexSet) {
  const g = new THREE.Group();
  g.name = "VC-28 Noma Aynalı Bench";
  const wood = walnut("Ceviz masif", tx, 0xb4a69c, 0.5);
  const fabric = fabricMat("Bej jakar kumaş", 28, [208, 192, 166]);

  // --- ayna (duvarda, z = 0 arka) ---
  const MW = 0.9,
    MH = 1.4,
    MT = 0.03,
    FW = 0.045;
  const mY = 0.44; // aynanın alt kenarı
  const mX = 0.2;
  const ctrl: [number, number][] = [
    [-0.06, 1.0],
    [0.12, 0.975],
    [0.27, 0.87],
    [0.37, 0.68],
    [0.44, 0.44],
    [0.47, 0.22],
    [0.41, 0.07],
    [0.23, 0.0],
    [-0.08, 0.0],
    [-0.33, 0.03],
    [-0.47, 0.13],
    [-0.47, 0.32],
    [-0.39, 0.58],
    [-0.28, 0.82],
    [-0.19, 0.96],
  ];
  const curve = new THREE.CatmullRomCurve3(
    ctrl.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    true,
    "centripetal",
  );
  let pts = curve.getSpacedPoints(180).slice(0, 180).map((p) => new THREE.Vector2(p.x, p.y));
  // ölçeği tam 90 × 140 cm'ye getir
  const bb = new THREE.Box2().setFromPoints(pts);
  pts = pts.map(
    (p) =>
      new THREE.Vector2(
        ((p.x - bb.min.x) / (bb.max.x - bb.min.x) - 0.5) * MW,
        ((p.y - bb.min.y) / (bb.max.y - bb.min.y)) * MH,
      ),
  );
  const ccw = THREE.ShapeUtils.area(pts) > 0;
  const offset = (d: number) =>
    pts.map((p, i) => {
      const a = pts[(i - 1 + pts.length) % pts.length];
      const b = pts[(i + 1) % pts.length];
      const t = b.clone().sub(a).normalize();
      const n = ccw ? new THREE.Vector2(-t.y, t.x) : new THREE.Vector2(t.y, -t.x); // içe
      return p.clone().addScaledVector(n, d);
    });
  const frameShape = new THREE.Shape(pts);
  frameShape.holes.push(new THREE.Path(offset(FW)));
  const fb = 0.006;
  const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: MT - 2 * fb,
    bevelEnabled: true,
    bevelSize: fb,
    bevelThickness: fb,
    bevelOffset: -fb,
    bevelSegments: 3,
    curveSegments: 4,
  });
  frameGeo.translate(0, 0, fb);
  const frame = new THREE.Mesh(compact(frameGeo, { meters: 0.9, rotate: true, ou: 0.3 }), wood);
  frame.position.set(mX, mY, 0);
  g.add(frame);
  const glassGeo = new THREE.ShapeGeometry(new THREE.Shape(offset(FW - 0.008)), 4);
  glassGeo.deleteAttribute("uv");
  const glass = new THREE.Mesh(glassGeo, mirrorGlass());
  glass.position.set(mX, mY, MT * 0.45);
  g.add(glass);
  g.add(new THREE.Mesh(new THREE.ShapeGeometry(frameShape, 2), std({ name: "Arka", color: 0x3a2a20, roughness: 0.9 })));
  g.children[g.children.length - 1].position.set(mX, mY, 0.001);
  g.children[g.children.length - 1].rotation.y = Math.PI;

  // --- bench (aynanın önünde) ---
  const BW = 1.3,
    BD = 0.45;
  const zc = MT + 0.006 + BD / 2;
  const legD = 0.26;
  const boardY = legD - 0.006;
  const boardT = 0.055;
  // küre ayaklar
  for (const x of [-0.36, 0.38]) {
    const sg = new THREE.SphereGeometry(legD / 2, 40, 28);
    projectUV(sg, { meters: 0.6, ou: x });
    const s = new THREE.Mesh(sg, wood);
    s.position.set(x, legD / 2, zc);
    g.add(s);
  }
  // tabla
  const board = compact(slab(roundRectShape(BW, BD, 0.13), boardT, 0.012, 3, 12), { meters: 1.1, ou: 0.2, ov: 0.4 });
  const boardM = new THREE.Mesh(board, wood);
  boardM.position.set(0, boardY, zc);
  g.add(boardM);
  // minder
  const top = boardY + boardT;
  const cW = 1.08,
    cD = 0.37,
    cH = 0.5 - top;
  const cush = compact(slab(roundRectShape(cW, cD, 0.07), cH, 0.055, 6, 10), { meters: 0.34 });
  const cm = new THREE.Mesh(cush, fabric);
  cm.position.set(0.075, top, zc + 0.005);
  g.add(cm);
  // silindir yastık: sağ uçta, derinlik yönünde
  const br = 0.095,
    bl = 0.36,
    rr = 0.02;
  const prof: THREE.Vector2[] = [new THREE.Vector2(0, -bl / 2)];
  for (let i = 0; i <= 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2);
    prof.push(new THREE.Vector2(br - rr + rr * Math.cos(a), -bl / 2 + rr + rr * Math.sin(a)));
  }
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    prof.push(new THREE.Vector2(br - rr + rr * Math.cos(a), bl / 2 - rr + rr * Math.sin(a)));
  }
  prof.push(new THREE.Vector2(0, bl / 2));
  const bol = new THREE.LatheGeometry(prof, 40);
  bol.rotateX(Math.PI / 2);
  projectUV(bol, { meters: 0.3 });
  const bm = new THREE.Mesh(bol, fabric);
  bm.position.set(0.48, 0.5 + br - 0.012, zc - 0.02);
  g.add(bm);
  return settle(g);
}

/* ------------------------------------------------------------------ */
/* VC-32 · Duru Ahşap Bench ve Ayna — bench 120×45×30, ayna 110×170     */
/* ------------------------------------------------------------------ */

/**
 * Yere basan, duvara dayalı kemerli ayna: profilli ceviz çerçeve (dış düz
 * bant + yuvarlak fitil + iç basamak). Önünde yuvarlak uçlu ceviz tabla,
 * solda silindir, sağda küre ayak ve krem bukle minder.
 */
export function buildDuru(tx: TexSet) {
  const g = new THREE.Group();
  g.name = "VC-32 Duru Ahşap Bench ve Ayna";
  const wood = walnut("Ceviz", tx, 0xd6c2ae, 0.55);
  const fabric = fabricMat("Krem bukle kumaş", 32, [226, 214, 196]);

  // --- kemerli ayna ---
  const MW = 1.1,
    MH = 1.7;
  const arch = (inset: number) => {
    const s = new THREE.Shape();
    const x = MW / 2 - inset;
    const r = MW / 2 - inset;
    s.moveTo(-x, inset);
    s.lineTo(x, inset);
    s.lineTo(x, MH - MW / 2);
    s.absarc(0, MH - MW / 2, r, 0, Math.PI, false);
    s.lineTo(-x, inset);
    return s;
  };
  const ring = (o: number, i: number, depth: number, bevel: number) => {
    const s = arch(o);
    const h = arch(i);
    s.holes.push(new THREE.Path(h.getPoints(32).reverse()));
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: depth - 2 * bevel,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelOffset: -bevel,
      bevelSegments: 4,
      curveSegments: 32,
    });
    geo.translate(0, 0, bevel);
    return compact(geo, { meters: 0.9, rotate: true, ou: o * 3 });
  };
  const MT = 0.035;
  const parts = [
    ring(0, 0.075, MT, 0.006), // dış bant
    ring(0.022, 0.05, MT + 0.012, 0.009), // yuvarlak fitil
    ring(0.06, 0.082, MT - 0.008, 0.004), // iç basamak
  ];
  for (const p of parts) g.add(new THREE.Mesh(p, wood));
  const glassGeo = new THREE.ShapeGeometry(arch(0.074), 24);
  glassGeo.deleteAttribute("uv");
  const glass = new THREE.Mesh(glassGeo, mirrorGlass());
  glass.position.z = 0.016;
  g.add(glass);
  const backGeo = new THREE.ShapeGeometry(arch(0), 16);
  backGeo.rotateY(Math.PI);
  backGeo.deleteAttribute("uv");
  g.add(new THREE.Mesh(backGeo, std({ name: "Arka", color: 0x3a2a20, roughness: 0.9 })));

  // --- bench ---
  const BW = 1.2,
    BD = 0.3;
  const bx = -0.05;
  const zc = MT + 0.012 + 0.01 + BD / 2;
  const legH = 0.24;
  const boardT = 0.048;
  // sol: silindir ayak
  const cyl = new THREE.CylinderGeometry(0.1, 0.1, legH, 40, 1);
  projectUV(cyl, { meters: 0.5, rotate: true });
  const cm = new THREE.Mesh(cyl, wood);
  cm.position.set(bx - 0.42, legH / 2, zc);
  g.add(cm);
  // sağ: küre ayak
  const sg = new THREE.SphereGeometry(0.123, 40, 28);
  projectUV(sg, { meters: 0.6, ou: 0.4 });
  const sm = new THREE.Mesh(sg, wood);
  sm.position.set(bx + 0.41, 0.123, zc);
  g.add(sm);
  // tabla: uçları yuvarlatılmış
  const board = compact(slab(roundRectShape(BW, BD, 0.13), boardT, 0.01, 3, 14), { meters: 1.1, ou: 0.6 });
  const bm = new THREE.Mesh(board, wood);
  bm.position.set(bx, legH, zc);
  g.add(bm);
  // minder: sağ tarafta
  const top = legH + boardT;
  const cush = compact(slab(roundRectShape(0.8, 0.265, 0.1), 0.45 - top, 0.05, 6, 12), { meters: 0.3 });
  const um = new THREE.Mesh(cush, fabric);
  um.position.set(bx + 0.17, top, zc + 0.003);
  g.add(um);
  return settle(g);
}

export const builders: Record<string, (tx: TexSet) => THREE.Group> = {
  "magma-tablo": buildMagma,
  "merlot-tablo": buildMerlot,
  "cabarnet-tablo": buildCabarnet,
  "noma-aynali-bench": buildNoma,
  "duru-ahsap-bench-ve-ayna": buildDuru,
};
