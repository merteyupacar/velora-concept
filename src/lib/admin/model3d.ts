"use client";

/**
 * Yeni ürünler için otomatik 3D model.
 *
 * Girdi: yapay zekânın macenta (#FF00FF) zemin üzerine çizdiği düz ön görünüş.
 * 1. Zemin ayıklanır, ürünün siluet maskesi çıkarılır.
 * 2. Maskenin dış çizgisi ve boşlukları (ör. ayak araları, açık bölmeler) çokgene çevrilir.
 * 3. Siluet ürünün derinliği kadar uzatılır; ön yüze ürünün kendi görüntüsü giydirilir.
 * 4. Model gerçek ölçülerinde (metre), taban merkezi orijinde, ön yüzü +Z'ye bakacak biçimde GLB olarak dışa aktarılır.
 */
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

type Pt = [number, number];

export type Model3dGirdi = {
  onGorunus: string; // data URL
  width_cm: number;
  height_cm: number;
  depth_cm: number;
  ad: string;
};

export type Model3dSonuc = { glb: Blob; kesim: string };

async function resimYukle(src: string) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  await img.decode();
  return img;
}

/** Macentaya yakınlık: 0 tam macenta, büyüdükçe uzak. */
function macentaUzaklik(r: number, g: number, b: number) {
  return Math.hypot(255 - r, g, 255 - b);
}

/** Zemin maskesi: kenarlardan başlayıp macentaya yakın piksellere yayılır; içte kalan saf macenta ceplere de bakar. */
function zeminMaskesi(data: Uint8ClampedArray, w: number, h: number) {
  const zemin = new Uint8Array(w * h);
  const yakin = (i: number, esik: number) => macentaUzaklik(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) < esik;
  const kuyruk: number[] = [];
  const ekle = (i: number) => {
    if (!zemin[i] && yakin(i, 150)) {
      zemin[i] = 1;
      kuyruk.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    ekle(x);
    ekle((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    ekle(y * w);
    ekle(y * w + w - 1);
  }
  while (kuyruk.length) {
    const i = kuyruk.pop()!;
    const x = i % w;
    const y = (i / w) | 0;
    if (x > 0) ekle(i - 1);
    if (x < w - 1) ekle(i + 1);
    if (y > 0) ekle(i - w);
    if (y < h - 1) ekle(i + w);
  }
  // içteki belirgin macenta cepler (raf arası, kulp boşluğu vb.)
  for (let i = 0; i < w * h; i++) if (!zemin[i] && yakin(i, 70)) zemin[i] = 1;
  return zemin;
}

/** Ürün piksellerindeki macenta sızıntısını temizler (kenar halesi). */
function sizintiTemizle(data: Uint8ClampedArray) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2];
    const fazla = Math.min(r, b) - g;
    if (fazla > 12) {
      data[i] = r - fazla * 0.85;
      data[i + 2] = b - fazla * 0.85;
    }
  }
}

/**
 * Izgara maskesinden kapalı sınır döngüleri: her dolu hücrenin boş komşusuyla ortak kenarı,
 * dolu taraf solda kalacak yönde eklenir ve kenarlar uç uca bağlanır.
 */
function donguler(mask: Uint8Array, w: number, h: number): Pt[][] {
  const dolu = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  const sonraki = new Map<string, Pt[]>();
  const anahtar = (p: Pt) => `${p[0]},${p[1]}`;
  const kenar = (a: Pt, b: Pt) => {
    const k = anahtar(a);
    const l = sonraki.get(k);
    if (l) l.push(b);
    else sonraki.set(k, [b]);
  };
  // y aşağı doğru büyür; köşe noktaları tam sayılardır
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!dolu(x, y)) continue;
      if (!dolu(x, y - 1)) kenar([x + 1, y], [x, y]); // üst
      if (!dolu(x, y + 1)) kenar([x, y + 1], [x + 1, y + 1]); // alt
      if (!dolu(x - 1, y)) kenar([x, y], [x, y + 1]); // sol
      if (!dolu(x + 1, y)) kenar([x + 1, y + 1], [x + 1, y]); // sağ
    }
  }
  const sonuc: Pt[][] = [];
  for (const [bas, liste] of sonraki) {
    while (liste.length) {
      const [sx, sy] = bas.split(",").map(Number);
      const dongu: Pt[] = [[sx, sy]];
      let p = liste.pop()!;
      let guvenlik = 0;
      while (anahtar(p) !== bas && guvenlik++ < 1e6) {
        dongu.push(p);
        const l = sonraki.get(anahtar(p));
        if (!l || !l.length) break;
        p = l.pop()!;
      }
      if (dongu.length >= 4) sonuc.push(dongu);
    }
  }
  return sonuc;
}

function alan(p: Pt[]) {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
}

/** Douglas-Peucker sadeleştirme (kapalı döngü). */
function sadelestir(p: Pt[], eps: number): Pt[] {
  if (p.length < 8) return p;
  const dp = (pts: Pt[]): Pt[] => {
    if (pts.length < 3) return pts;
    const [ax, ay] = pts[0];
    const [bx, by] = pts[pts.length - 1];
    const dx = bx - ax,
      dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    let enUzak = 0,
      idx = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > enUzak) {
        enUzak = d;
        idx = i;
      }
    }
    if (enUzak <= eps) return [pts[0], pts[pts.length - 1]];
    const a = dp(pts.slice(0, idx + 1));
    const b = dp(pts.slice(idx));
    return [...a.slice(0, -1), ...b];
  };
  const yari = p.length >> 1;
  const a = dp(p.slice(0, yari + 1));
  const b = dp([...p.slice(yari), p[0]]);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

function icinde(pt: Pt, poly: Pt[]) {
  let ic = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) ic = !ic;
  }
  return ic;
}

export async function model3dUret(g: Model3dGirdi): Promise<Model3dSonuc> {
  const W = g.width_cm / 100;
  const H = g.height_cm / 100;
  const D = Math.max(0.01, g.depth_cm / 100);

  // 1) ön görünüşü oku, zemini ayıkla
  const kaynak = await resimYukle(g.onGorunus);
  const k = Math.min(1, 1024 / Math.max(kaynak.naturalWidth, kaynak.naturalHeight));
  const cw = Math.round(kaynak.naturalWidth * k);
  const ch = Math.round(kaynak.naturalHeight * k);
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(kaynak, 0, 0, cw, ch);
  const veri = ctx.getImageData(0, 0, cw, ch);
  const zemin = zeminMaskesi(veri.data, cw, ch);

  // ürün sınır kutusu
  let x0 = cw,
    y0 = ch,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++)
      if (!zemin[y * cw + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0 || (x1 - x0) * (y1 - y0) < 400) throw new Error("Ürün görüntüde ayırt edilemedi.");
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;

  // 2) kırpılmış, temizlenmiş doku (zemin şeffaf)
  sizintiTemizle(veri.data);
  for (let i = 0; i < cw * ch; i++) if (zemin[i]) veri.data[i * 4 + 3] = 0;
  ctx.putImageData(veri, 0, 0);
  const doku = document.createElement("canvas");
  doku.width = bw;
  doku.height = bh;
  const dctx = doku.getContext("2d")!;
  // kenar piksellerini dışa doğru biraz yayarak doku sızıntısını önle
  dctx.drawImage(c, x0, y0, bw, bh, 0, 0, bw, bh);
  const kesim = doku.toDataURL("image/png");
  const dolgu = document.createElement("canvas");
  dolgu.width = bw;
  dolgu.height = bh;
  const fctx = dolgu.getContext("2d")!;
  for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [0, 0]] as const) fctx.drawImage(doku, ox, oy);

  // yan yüzler için ortalama renk (kenar pikselleri)
  const kd = dctx.getImageData(0, 0, bw, bh).data;
  let rs = 0,
    gs = 0,
    bs = 0,
    n = 0;
  for (let i = 0; i < kd.length; i += 16) {
    if (kd[i + 3] < 200) continue;
    rs += kd[i];
    gs += kd[i + 1];
    bs += kd[i + 2];
    n++;
  }
  const yanRenk = n ? new THREE.Color(`rgb(${(rs / n) | 0},${(gs / n) | 0},${(bs / n) | 0})`) : new THREE.Color(0x8a6a4c);

  // 3) siluet → çokgenler (düşük çözünürlüklü ızgara)
  const gk = Math.min(1, 220 / Math.max(bw, bh));
  const gw = Math.max(4, Math.round(bw * gk));
  const gh = Math.max(4, Math.round(bh * gk));
  const maske = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      const px = x0 + Math.min(bw - 1, Math.floor(((x + 0.5) / gw) * bw));
      const py = y0 + Math.min(bh - 1, Math.floor(((y + 0.5) / gh) * bh));
      maske[y * gw + x] = zemin[py * cw + px] ? 0 : 1;
    }
  const tum = donguler(maske, gw, gh);
  const toplam = gw * gh;
  const disler: Pt[][] = [];
  const delikler: Pt[][] = [];
  for (const d of tum) {
    const a = alan(d);
    if (Math.abs(a) < toplam * 0.002) continue;
    const s = sadelestir(d, 0.9);
    // y aşağı büyüdüğü için: dolu taraf solda → dış döngüler negatif alanlı
    (a < 0 ? disler : delikler).push(s);
  }
  if (!disler.length) throw new Error("Ürün silueti çıkarılamadı.");

  const olcek = (p: Pt): THREE.Vector2 => new THREE.Vector2((p[0] / gw - 0.5) * W, (1 - p[1] / gh) * H);
  const sekiller: THREE.Shape[] = [];
  for (const dis of disler) {
    const sekil = new THREE.Shape(dis.map(olcek).reverse());
    for (const del of delikler) if (icinde(del[0], dis)) sekil.holes.push(new THREE.Path(del.map(olcek).reverse()));
    sekiller.push(sekil);
  }

  // 4) gövde: siluet derinlik kadar uzatılır; ön/arka yüze ürün görüntüsü
  const uv: THREE.UVGenerator = {
    generateTopUV(_g, v, a, b, cc) {
      return [a, b, cc].map((i) => new THREE.Vector2(v[i * 3] / W + 0.5, v[i * 3 + 1] / H));
    },
    generateSideWallUV() {
      return [new THREE.Vector2(0, 0), new THREE.Vector2(1, 0), new THREE.Vector2(1, 1), new THREE.Vector2(0, 1)];
    },
  };
  const geo = new THREE.ExtrudeGeometry(sekiller, { depth: D, bevelEnabled: false, UVGenerator: uv });
  geo.translate(0, 0, -D / 2);
  geo.computeVertexNormals();

  const harita = new THREE.CanvasTexture(dolgu);
  harita.colorSpace = THREE.SRGBColorSpace;
  harita.flipY = true;
  harita.anisotropy = 8;
  harita.userData.mimeType = "image/jpeg";
  const on = new THREE.MeshStandardMaterial({ name: "Ön yüz", map: harita, roughness: 0.55, metalness: 0 });
  const yan = new THREE.MeshStandardMaterial({ name: "Yan yüz", color: yanRenk, roughness: 0.65, metalness: 0 });
  const govde = new THREE.Mesh(geo, [on, yan]);
  govde.name = g.ad;
  const grup = new THREE.Group();
  grup.name = g.ad;
  grup.add(govde);

  // 5) GLB
  const exporter = new GLTFExporter();
  const glb = (await exporter.parseAsync(grup, { binary: true, maxTextureSize: 2048 })) as ArrayBuffer;
  geo.dispose();
  harita.dispose();
  return { glb: new Blob([glb], { type: "model/gltf-binary" }), kesim };
}
