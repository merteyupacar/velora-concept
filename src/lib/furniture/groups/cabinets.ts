/**
 * Dolaplar grubu: gardıroplar, çok amaçlı dolap, vitrin, kahve köşeleri ve TV bar.
 * Ölçüler metre; orijin taban merkezinde (y = 0 zemin); ön yüz +Z.
 *
 * Statik parçalar malzeme başına tek geometride birleştirilir (Parts sınıfı),
 * böylece GLB küçük ve az çizim çağrılı kalır.
 */
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box, canvasTexture, imgTex, mergeGeometries, projectUV, std, THREE, type TexSet, type UVOpts, type V3 } from "../kit";

type G = THREE.BufferGeometry;
type M = THREE.Material;

/* ------------------------------------------------------------------ */
/* Ortak yardımcılar                                                   */
/* ------------------------------------------------------------------ */

/** Geometrileri malzemeye göre biriktirir, sonda tek mesh olarak birleştirir. */
class Parts {
  private map = new Map<M, G[]>();

  add(mat: M, g: G, uv?: UVOpts) {
    if (uv) projectUV(g, uv);
    let geo = g;
    if (!geo.index) {
      const n = geo.attributes.position.count;
      const idx = new Array(n);
      for (let i = 0; i < n; i++) idx[i] = i;
      geo.setIndex(idx);
    }
    for (const k of Object.keys(geo.attributes)) {
      if (k !== "position" && k !== "normal" && k !== "uv") geo.deleteAttribute(k);
    }
    geo.clearGroups();
    geo = geo.index!.count > 0 ? geo : geo;
    const arr = this.map.get(mat) ?? [];
    arr.push(geo);
    this.map.set(mat, arr);
    return geo;
  }

  /** Yuvarlatılmış kutu ekler (kit.box ile aynı imza). */
  box(w: number, h: number, d: number, mat: M, pos: V3, uv?: UVOpts, radius = 0.0025) {
    // küçük parçalarda yuvarlatma görünmez; düz kutu ile boyut tasarrufu
    const big = Math.min(w, h, d) >= 0.012 && Math.max(w, h, d) >= 0.25 && Math.min(w, h) >= 0.04;
    const m = box(w, h, d, mat, [0, 0, 0], uv, big ? radius : 0);
    m.geometry.translate(pos[0], pos[1], pos[2]);
    return this.add(mat, m.geometry);
  }

  /**
   * Birleştirip gruba ekler. D verilirse: kulplar vb. katalog derinliğini
   * aşıyorsa model Z'de katalog derinliğine sığdırılır; X/Z merkezlenir.
   */
  flush(group: THREE.Group, D?: number) {
    const geos: [THREE.BufferGeometry, M][] = [];
    for (const [mat, list] of this.map) geos.push([mergeVertices(mergeGeometries(list, false)!, 1e-5), mat]);
    this.map.clear();
    const bb = new THREE.Box3();
    for (const [geo] of geos) {
      geo.computeBoundingBox();
      bb.union(geo.boundingBox!);
    }
    const c = bb.getCenter(new THREE.Vector3());
    const depth = bb.max.z - bb.min.z;
    const k = D && depth > D + 0.002 ? D / depth : 1;
    const m = new THREE.Matrix4().makeScale(1, 1, k).multiply(new THREE.Matrix4().makeTranslation(-c.x, 0, -c.z));
    for (const [geo, mat] of geos) {
      geo.applyMatrix4(m);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = mat.name;
      if ((mat as THREE.MeshStandardMaterial).transparent) mesh.renderOrder = 2;
      group.add(mesh);
    }
    return group;
  }
}

/** Kemerli dikdörtgen yol: alt kenar y0, genişlik w, kemer tepesi yTop (yarıçap w/2). */
function archPath<T extends THREE.Path>(p: T, cx: number, y0: number, w: number, yTop: number) {
  const r = w / 2;
  const yc = yTop - r;
  p.moveTo(cx - r, y0);
  p.lineTo(cx + r, y0);
  p.lineTo(cx + r, yc);
  p.absarc(cx, yc, r, 0, Math.PI, false);
  p.lineTo(cx - r, y0);
  return p;
}

/**
 * Altı açık kemer çerçeve (∩ biçimli tek kontur), x = 0'da ortalı.
 * Dış: genişlik wo, tepe yTopO; outerRect=true ise dış üst köşeler düz.
 * İç açıklık: genişlik wi, tepe yTopI; alt kenar y0 boyunca açık.
 */
function archFrame(y0: number, wo: number, yTopO: number, wi: number, yTopI: number, outerRect = false) {
  const ro = wo / 2,
    ri = wi / 2;
  const s = new THREE.Shape();
  s.moveTo(-ro, y0);
  s.lineTo(-ri, y0);
  s.lineTo(-ri, yTopI - ri);
  s.absarc(0, yTopI - ri, ri, Math.PI, 0, true);
  s.lineTo(ri, y0);
  s.lineTo(ro, y0);
  if (outerRect) {
    s.lineTo(ro, yTopO);
    s.lineTo(-ro, yTopO);
  } else {
    s.lineTo(ro, yTopO - ro);
    s.absarc(0, yTopO - ro, ro, 0, Math.PI, false);
  }
  s.lineTo(-ro, y0);
  return s;
}

/** Yuvarlak köşeli dikdörtgen yol (merkez cx,cy). */
function roundRectPath<T extends THREE.Path>(p: T, cx: number, cy: number, w: number, h: number, r: number) {
  const x0 = cx - w / 2,
    x1 = cx + w / 2,
    y0 = cy - h / 2,
    y1 = cy + h / 2;
  p.moveTo(x0 + r, y0);
  p.lineTo(x1 - r, y0);
  p.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  p.lineTo(x1, y1 - r);
  p.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  p.lineTo(x0 + r, y1);
  p.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(x0, y0 + r);
  p.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return p;
}

/** Şekli z0'dan başlayarak +Z yönünde depth kadar çeker. */
function extrude(shape: THREE.Shape, depth: number, z0: number, bevel = 0, seg = 36) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.0005, depth - 2 * bevel),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: bevel > 0 ? -bevel : 0,
    bevelSegments: 1,
    curveSegments: seg,
  });
  g.translate(0, 0, z0 + bevel);
  return g;
}

/** Yarım silindir (yalnız ön yarısı) dikey nervür. */
function halfRib(x: number, y0: number, y1: number, z: number, r: number, seg = 6) {
  const g = new THREE.CylinderGeometry(r, r, y1 - y0, seg, 1, true, -Math.PI / 2, Math.PI);
  g.translate(x, (y0 + y1) / 2, z);
  return g;
}

/** x0..x1 aralığına dikey nervürler; isteğe bağlı üst sınır fonksiyonu (kemer). */
function flutes(
  P: Parts,
  mat: M,
  x0: number,
  x1: number,
  y0: number,
  y1: number | ((x: number) => number),
  z: number,
  r: number,
  pitch: number,
  uv?: UVOpts,
) {
  const n = Math.max(1, Math.round((x1 - x0) / pitch));
  const p = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + p / 2 + i * p;
    const top = typeof y1 === "number" ? y1 : y1(x);
    if (top - y0 > 0.01) P.add(mat, halfRib(x, y0, top, z, r), uv);
  }
}

/** Kapak: düz panel + kabarık çerçeve çıtaları (shaker / çerçeveli kapak). Ön yüz z. */
function shakerDoor(P: Parts, mat: M, cx: number, cy: number, w: number, h: number, z: number, frame = 0.055, t = 0.02) {
  P.box(w, h, t, mat, [cx, cy, z - t / 2]);
  const rd = 0.007;
  const zr = z + rd / 2;
  P.box(w, frame, rd, mat, [cx, cy + h / 2 - frame / 2, zr]);
  P.box(w, frame, rd, mat, [cx, cy - h / 2 + frame / 2, zr]);
  P.box(frame, h - 2 * frame, rd, mat, [cx - w / 2 + frame / 2, cy, zr]);
  P.box(frame, h - 2 * frame, rd, mat, [cx + w / 2 - frame / 2, cy, zr]);
  // iç pah: ince eğimli kenar hissi için ikinci ince çıta
  const b = 0.008;
  const iw = w - 2 * frame,
    ih = h - 2 * frame;
  const z2 = z + 0.002;
  P.box(iw, b, 0.004, mat, [cx, cy + ih / 2 - b / 2, z2]);
  P.box(iw, b, 0.004, mat, [cx, cy - ih / 2 + b / 2, z2]);
  P.box(b, ih - 2 * b, 0.004, mat, [cx - iw / 2 + b / 2, cy, z2]);
  P.box(b, ih - 2 * b, 0.004, mat, [cx + iw / 2 - b / 2, cy, z2]);
}

/** Yuvarlak çubuk kulp, iki ayakla kapağa bağlı. vertical=false → yatay. Kapak yüzü zFace. */
function barHandle(P: Parts, mat: M, x: number, y: number, zFace: number, len: number, vertical = true, r = 0.0055, off = 0.028) {
  const rod = new THREE.CylinderGeometry(r, r, len, 12, 1, false);
  if (!vertical) rod.rotateZ(Math.PI / 2);
  rod.translate(x, y, zFace + off);
  P.add(mat, rod);
  const inset = Math.min(0.03, len * 0.15);
  for (const s of [-1, 1]) {
    const leg = new THREE.CylinderGeometry(r * 0.8, r * 0.8, off, 10, 1, false);
    leg.rotateX(Math.PI / 2);
    const px = vertical ? x : x + s * (len / 2 - inset);
    const py = vertical ? y + s * (len / 2 - inset) : y;
    leg.translate(px, py, zFace + off / 2);
    P.add(mat, leg);
  }
}

/** Küçük yuvarlak düğme kulp. */
function knob(P: Parts, mat: M, x: number, y: number, zFace: number, r = 0.012) {
  const stem = new THREE.CylinderGeometry(r * 0.45, r * 0.55, 0.018, 12);
  stem.rotateX(Math.PI / 2);
  stem.translate(x, y, zFace + 0.009);
  P.add(mat, stem);
  const head = new THREE.SphereGeometry(r, 16, 10);
  head.scale(1, 1, 0.75);
  head.translate(x, y, zFace + 0.018 + r * 0.5);
  P.add(mat, head);
}

/** Cam paneli (ince kutu). */
function pane(P: Parts, mat: M, w: number, h: number, pos: V3, t = 0.005) {
  const g = new THREE.BoxGeometry(w, h, t);
  g.translate(pos[0], pos[1], pos[2]);
  P.add(mat, g);
}

/**
 * Ahşap malzeme: renk + normal haritası (pürüzlülük haritası yok → GLB küçük).
 * Aynı doku nesneleri farklı renkte ikinci malzemeye clone ile paylaşılır.
 */
function woodMat(name: string, tx: TexSet, key: string, color: number, roughness = 0.62, normalScale = 0.6) {
  return new THREE.MeshStandardMaterial({
    name,
    color,
    map: imgTex(tx[`${key}_diff`], true),
    normalMap: imgTex(tx[`${key}_nor`], false),
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughness,
    metalness: 0,
  });
}
function tintClone(m: THREE.MeshStandardMaterial, name: string, color: number) {
  const c = m.clone();
  c.name = name;
  c.color.setHex(color);
  return c;
}

const ledMat = () =>
  std({ name: "Sıcak LED", color: 0xffd29a, emissive: 0xffb061, emissiveIntensity: 3.0, roughness: 0.4 });
const goldMat = () => std({ name: "Altın metal", color: 0xc9a050, metalness: 0.9, roughness: 0.28 });

/** Çizgili / nervürlü cam dokusu (dikey kanallar). 1 karo = 8 kanal. */
function reededTexture() {
  const t = canvasTexture(256, 64, (ctx, w, h) => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const gr = ctx.createLinearGradient((i * w) / n, 0, ((i + 1) * w) / n, 0);
      gr.addColorStop(0, "#9a8f84");
      gr.addColorStop(0.35, "#f4efe8");
      gr.addColorStop(0.6, "#d8d0c6");
      gr.addColorStop(1, "#7f756b");
      ctx.fillStyle = gr;
      ctx.fillRect((i * w) / n, 0, w / n, h);
    }
  });
  t.userData.mimeType = "image/jpeg";
  return t;
}

/** Beyaz mermer: krem zemin üstünde gri damarlar (tek seferlik prosedürel). */
function marbleTexture(seed: number) {
  const t = canvasTexture(1024, 1024, (ctx, w, h) => {
    let s = seed;
    const r = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    ctx.fillStyle = "#ece6dd";
    ctx.fillRect(0, 0, w, h);
    // yumuşak bulutlar
    for (let i = 0; i < 40; i++) {
      const x = r() * w,
        y = r() * h,
        rad = 80 + r() * 220;
      const gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const c = r() > 0.5 ? "230,222,210" : "246,243,238";
      gr.addColorStop(0, `rgba(${c},0.5)`);
      gr.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = gr;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // damarlar
    const vein = (x: number, y: number, ang: number, len: number, width: number, alpha: number, depth: number) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      let a = ang;
      for (let k = 0; k < len; k++) {
        a += (r() - 0.5) * 0.22 + (ang - a) * 0.04;
        x += Math.cos(a) * 7;
        y += Math.sin(a) * 7;
        ctx.lineTo(x, y);
        if (depth > 0 && r() < 0.012) vein(x, y, a + (r() - 0.5) * 1.4, len * 0.35, width * 0.55, alpha * 0.75, depth - 1);
      }
      ctx.strokeStyle = `rgba(88,82,78,${alpha})`;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    };
    ctx.filter = "blur(2px)";
    for (let i = 0; i < 4; i++) vein(r() * w * 0.2, r() * h, -0.7 + r() * 0.4, 200, 6 + r() * 6, 0.12, 0);
    ctx.filter = "blur(0.6px)";
    for (let i = 0; i < 4; i++) vein(r() * w * 0.3, r() * h, -0.7 + r() * 0.5, 200, 1.4 + r() * 2, 0.6, 1);
    ctx.filter = "none";
  });
  t.userData.mimeType = "image/jpeg";
  return t;
}

/* ------------------------------------------------------------------ */
/* VC-001 · Vera Gardırop — 320 × 280 × 55 cm                          */
/* ------------------------------------------------------------------ */
/*
 * 4 düz lake kapak (iki çift), çift arasında dikey kanal ve uzun siyah
 * çubuk kulp; ortada iki nervürlü sabit panel ve siyah ince çerçeveli
 * füme (reflekte) cam kapaklar; camın ardında LED'li raflar.
 */
function buildVera() {
  const W = 3.2,
    H = 2.8,
    D = 0.55;
  const g = new THREE.Group();
  g.name = "VC-001 Vera Gardırop";
  const P = new Parts();

  const lak = std({ name: "Gri-bej lake", color: 0xb7aa9c, roughness: 0.48 });
  const inner = std({ name: "İç gövde", color: 0x58514b, roughness: 0.7, emissive: 0xffc890, emissiveIntensity: 0.05 });
  const gapMat = std({ name: "Derz", color: 0x2a2521, roughness: 0.9 });
  const black = std({ name: "Siyah metal", color: 0x1c1a19, metalness: 0.7, roughness: 0.38 });
  const glass = std({
    name: "Reflekte cam",
    color: 0x6a5e55,
    roughness: 0.05,
    metalness: 0.2,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  const led = ledMat();

  const dT = 0.022;
  const zF = D / 2; // kapak ön yüzü
  const gap = 0.004;
  const y0 = 0.012,
    y1 = H - 0.008;
  const dh = y1 - y0;
  const cy = (y0 + y1) / 2;

  // yerleşim (soldan sağa): kapak çifti | nervürlü | cam çift | nervürlü | kapak çifti
  const glassHalf = 0.35;
  // gövde kabuğu: iki yan blok (dolu) + cam bölümü için açık kasa
  const sideW = W / 2 - glassHalf;
  const cD = D - dT - 0.003;
  for (const s of [-1, 1]) {
    P.box(sideW, H, cD, lak, [s * (glassHalf + sideW / 2), H / 2, -(dT + 0.003) / 2]);
    P.box(sideW - 0.01, H - 0.02, 0.004, gapMat, [s * (glassHalf + sideW / 2), H / 2, zF - dT - 0.002]);
  }
  P.box(2 * glassHalf, 0.02, cD, lak, [0, 0.01, -(dT + 0.003) / 2]);
  P.box(2 * glassHalf, 0.02, cD, lak, [0, H - 0.01, -(dT + 0.003) / 2]);
  P.box(W - 0.01, 0.012, 0.01, gapMat, [0, 0.006, zF - 0.01]); // alt gölge çizgisi
  const fluteW = 0.34;
  const pairW = W / 2 - glassHalf - fluteW; // 0.91
  const chW = 0.045; // kulp kanalı
  const doorW = (pairW - chW) / 2;

  const zD = zF - dT / 2;

  for (const s of [-1, 1]) {
    const xo = s * (W / 2); // dış kenar
    const xi = s * (W / 2 - pairW); // iç kenar
    const left = Math.min(xo, xi);
    // düz kapaklar ve kanal
    const xA = left + doorW / 2;
    const xCh = left + doorW + chW / 2;
    const xB = left + doorW + chW + doorW / 2;
    P.box(doorW - gap, dh, dT, lak, [xA, cy, zD]);
    P.box(doorW - gap, dh, dT, lak, [xB, cy, zD]);
    // kanal: iki ince gölge çizgisi arasında geri çekilmiş profil
    P.box(chW - 0.012, dh, dT - 0.008, lak, [xCh, cy, zD - 0.004]);
    // uzun siyah çubuk kulp (alt yarıda)
    const hl = 1.06;
    P.box(0.016, hl, 0.02, black, [xCh, 0.06 + hl / 2, zF + 0.002], undefined, 0.004);
    // nervürlü sabit panel
    const fx0 = s < 0 ? -W / 2 + pairW + gap / 2 : glassHalf + gap / 2;
    const fx1 = fx0 + fluteW - gap;
    P.box(fx1 - fx0, dh, dT - 0.006, lak, [(fx0 + fx1) / 2, cy, zD - 0.003]);
    flutes(P, lak, fx0 + 0.004, fx1 - 0.004, y0 + 0.004, y1 - 0.004, zF - 0.006, 0.0065, 0.0185);
  }

  // cam bölüm: iç gövde, raflar, LED
  const gx = glassHalf - 0.002;
  const zBack = -D / 2 + 0.02;
  const iw = 2 * glassHalf - 0.04;
  P.box(iw, dh - 0.04, 0.01, inner, [0, cy, zBack]); // arka
  for (const s of [-1, 1]) P.box(0.01, dh - 0.04, D - 0.08, inner, [s * (glassHalf - 0.025), cy, -0.02]);
  const shelfYs = [0.28, 0.64, 1.0, 1.36, 1.72, 2.08, 2.44];
  for (const sy of shelfYs) {
    P.box(iw - 0.01, 0.018, D - 0.1, inner, [0, sy, -0.035], undefined, 0.003);
    P.box(iw - 0.04, 0.008, 0.012, led, [0, sy - 0.013, 0.15]);
  }
  P.box(iw - 0.06, 0.006, 0.012, led, [0, H - 0.07, 0.15]); // tavan LED
  // cam kapaklar: siyah ince çerçeve + füme cam
  const fw = 0.022;
  for (const s of [-1, 1]) {
    const cx = s * (gx / 2);
    const w = gx - gap;
    const z = zF - 0.01;
    P.box(w, fw, 0.02, black, [cx, y1 - fw / 2, z], undefined, 0.002);
    P.box(w, fw, 0.02, black, [cx, y0 + fw / 2, z], undefined, 0.002);
    P.box(fw, dh - 2 * fw, 0.02, black, [cx - w / 2 + fw / 2, cy, z], undefined, 0.002);
    P.box(fw, dh - 2 * fw, 0.02, black, [cx + w / 2 - fw / 2, cy, z], undefined, 0.002);
    pane(P, glass, w - 2 * fw + 0.004, dh - 2 * fw + 0.004, [cx, cy, z]);
  }
  return P.flush(g, D);
}

/* ------------------------------------------------------------------ */
/* VC-4 · Mira Gardırop — 120 × 260 × 50 cm                            */
/* ------------------------------------------------------------------ */
/*
 * 4 krem membran kapak; her kapak çiftinde iki kapağa bölünen kabartma
 * kemer çıtası; çift birleşiminde oval (stadyum) altın kulp; altta iki
 * çerçeveli çekmece ve küçük altın çekme kulp; geri çekik baza.
 */
function buildMira() {
  const W = 1.2,
    H = 2.6,
    D = 0.5;
  const g = new THREE.Group();
  g.name = "VC-4 Mira Gardırop";
  const P = new Parts();

  const cream = std({ name: "Krem membran", color: 0xe9dfd2, roughness: 0.55 });
  const gapMat = std({ name: "Derz", color: 0x6b6158, roughness: 0.9 });
  const gold = goldMat();

  const dT = 0.02;
  const zF = D / 2;
  const plinth = 0.06;
  const gap = 0.004;

  // gövde, baza (geri çekik)
  P.box(W, H - plinth, D - dT - 0.003, cream, [0, plinth + (H - plinth) / 2, -(dT + 0.003) / 2]);
  P.box(W - 0.02, plinth, D - 0.06, cream, [0, plinth / 2, -0.03]);
  P.box(W - 0.01, H - plinth - 0.01, 0.004, gapMat, [0, plinth + (H - plinth) / 2, zF - dT - 0.002]);

  const yDr0 = plinth + 0.002,
    yDr1 = 0.495;
  const yD0 = 0.5,
    yD1 = H - 0.003;
  const doorW = W / 4;
  const zD = zF - dT / 2;

  // kapaklar
  for (let i = 0; i < 4; i++) {
    const x = -W / 2 + doorW / 2 + i * doorW;
    P.box(doorW - gap, yD1 - yD0, dT, cream, [x, (yD0 + yD1) / 2, zD]);
  }
  // kemer kabartma çıtası (her çift için tek kemer)
  const bead = 0.011;
  for (const pc of [-W / 4, W / 4]) {
    const inset = 0.055;
    const aw = W / 2 - 2 * inset;
    const yb = yD0 + 0.05;
    const yt = yD1 - 0.07;
    const outer = archPath(new THREE.Shape(), pc, yb, aw, yt);
    const hole = archPath(new THREE.Path(), pc, yb + bead, aw - 2 * bead, yt - bead);
    outer.holes.push(hole);
    P.add(cream, extrude(outer, 0.007, zF - 0.001, 0.0025, 32));
    // oval altın kulp çift birleşiminde
    const hh = 0.41,
      hw = 0.1,
      hy = 1.06;
    const r = hw / 2;
    const path = new THREE.CurvePath<THREE.Vector3>();
    const zH = zF + 0.034;
    const arcPts = (cy0: number, a0: number, a1: number) => {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 10; k++) {
        const a = a0 + ((a1 - a0) * k) / 10;
        pts.push(new THREE.Vector3(pc + r * Math.cos(a), cy0 + r * Math.sin(a), zH));
      }
      return pts;
    };
    const top = arcPts(hy + hh / 2 - r, 0, Math.PI);
    const bot = arcPts(hy - hh / 2 + r, Math.PI, Math.PI * 2);
    const loop = [...top, ...bot, top[0]];
    for (let k = 0; k < loop.length - 1; k++) path.add(new THREE.LineCurve3(loop[k], loop[k + 1]));
    const tube = new THREE.TubeGeometry(path, 80, 0.0075, 8, true);
    P.add(gold, tube);
    // bağlantı ayakları (üst ve alt, kapaklara)
    for (const yy of [hy + hh / 2 - 0.03, hy - hh / 2 + 0.03]) {
      for (const dx of [-r, r]) {
        const leg = new THREE.CylinderGeometry(0.0045, 0.0045, 0.034, 8);
        leg.rotateX(Math.PI / 2);
        leg.translate(pc + dx, yy, zF + 0.017);
        P.add(gold, leg);
      }
    }
  }
  // çekmeceler: çerçeveli ön + küçük altın çekme kulp
  for (const s of [-1, 1]) {
    const x = (s * W) / 4;
    shakerDoor(P, cream, x, (yDr0 + yDr1) / 2, W / 2 - gap, yDr1 - yDr0, zF, 0.06);
    const ky = yDr1 - 0.04;
    P.box(0.05, 0.012, 0.012, gold, [x, ky, zF + 0.024], undefined, 0.003);
    P.box(0.018, 0.02, 0.022, gold, [x, ky, zF + 0.011], undefined, 0.003);
  }
  return P.flush(g, D);
}

/* ------------------------------------------------------------------ */
/* VC-18 · Terra Gardırop — 270 × 280 × 55 cm                          */
/* ------------------------------------------------------------------ */
/*
 * 6 mor-gri membran kapak (3 çift). Her çiftte sol kapaktaki dikey
 * kanallar birleşime doğru çeyrek daireyle kıvrılır, sağ kapakta aynı
 * kanallar ters çeyrek daireyle devam edip aşağı iner (S biçimi).
 * Birleşim boyunca iki parçalı uzun çubuk kulp.
 */
function buildTerra() {
  const W = 2.7,
    H = 2.8,
    D = 0.55;
  const g = new THREE.Group();
  g.name = "VC-18 Terra Gardırop";
  const P = new Parts();

  const mauve = std({ name: "Mürdüm membran", color: 0x857b86, roughness: 0.52 });
  const gapMat = std({ name: "Derz", color: 0x231f23, roughness: 0.9 });

  const dT = 0.022;
  const zF = D / 2;
  const gap = 0.004;
  const y0 = 0.008,
    y1 = H - 0.004;
  const doorW = W / 6;

  P.box(W, H, D - dT - 0.003, mauve, [0, H / 2, -(dT + 0.003) / 2]);
  P.box(W - 0.01, H - 0.01, 0.004, gapMat, [0, H / 2, zF - dT - 0.002]);
  for (let i = 0; i < 6; i++) {
    const x = -W / 2 + doorW / 2 + i * doorW;
    P.box(doorW - gap, y1 - y0, dT, mauve, [x, (y0 + y1) / 2, zF - dT / 2]);
  }

  const rr = 0.0058; // nervür yarıçapı
  const n = 12;
  const pitch = 0.02;
  const rMin = 0.04;
  const rMax = rMin + (n - 1) * pitch;
  const zR = zF;
  const yTopRib = H - 0.045;
  const yBotRib = 0.045;
  const pairCenters = [-doorW * 2, 0, doorW * 2];
  const yLs = [1.36, 1.44, 1.4]; // fotoğraftaki hafif farklı yükseklikler
  pairCenters.forEach((pcx, pi) => {
    const xs = pcx; // çift birleşimi
    const yc = yLs[pi];
    const yc2 = yc - (rMin + rMax);
    for (let i = 0; i < n; i++) {
      const r = rMin + i * pitch;
      // sol kapak: dikey iniş + birleşime dönen çeyrek kavis
      P.add(mauve, halfRib(xs - r, yc, yTopRib - i * 0.0, zR, rr));
      const t1 = new THREE.TorusGeometry(r, rr, 5, 14, Math.PI / 2);
      t1.rotateZ(Math.PI); // 180°..270°
      t1.translate(xs, yc, zR);
      P.add(mauve, t1);
      // sağ kapak: birleşimden çıkan çeyrek kavis + dikey iniş
      const r2 = rMin + rMax - r;
      const t2 = new THREE.TorusGeometry(r2, rr, 5, 14, Math.PI / 2); // 0°..90°
      t2.translate(xs, yc2, zR);
      P.add(mauve, t2);
      P.add(mauve, halfRib(xs + r2, yBotRib, yc2, zR, rr));
    }
    // birleşimde iki parçalı çubuk kulp (sol: üstte, sağ: altta)
    const hw = 0.022;
    const hd = 0.026;
    const yBar = yc - rMin + 0.005;
    P.box(hw, yTopRib + 0.01 - yBar, hd, mauve, [xs - hw / 2 - 0.004, (yTopRib + 0.01 + yBar) / 2, zF + hd / 2], undefined, 0.009);
    P.box(hw, yBar - 0.05, hd, mauve, [xs + hw / 2 + 0.004, (yBar + 0.05) / 2, zF + hd / 2], undefined, 0.009);
  });
  return P.flush(g, D);
}

/* ------------------------------------------------------------------ */
/* VC-12 · Elora Çok Amaçlı Dolap — 160 × 280 × 50 cm                  */
/* ------------------------------------------------------------------ */
/*
 * Alt gövde: sol/sağ çerçeveli kapak, ortada 3 çekmece, altın kulplar,
 * açık renk tezgâh. Üst gövde (daha sığ): iki yanda kemer camlı vitrin
 * kuleleri (nervürlü arka, cam raflar, LED) ve altlarında küçük çekmece;
 * ortada nervürlü arkalıklı kemerli niş, iki LED'li açık raf.
 */
function buildElora(tx: TexSet) {
  void tx;
  const W = 1.6,
    H = 2.8,
    D = 0.5;
  const g = new THREE.Group();
  g.name = "VC-12 Elora Çok Amaçlı Dolap";
  const P = new Parts();

  const upperM = std({ name: "Krem membran", color: 0xece4d8, roughness: 0.55 });
  const lowerM = std({ name: "Bej membran", color: 0xd4c8b8, roughness: 0.55 });
  const nicheM = std({ name: "Niş iç yüzey", color: 0xe9dccb, roughness: 0.7, emissive: 0xffa55c, emissiveIntensity: 0.06 });
  const topM = std({ name: "Kuvars tezgâh", color: 0xf1ede7, roughness: 0.3 });
  const gapMat = std({ name: "Derz", color: 0x7a7066, roughness: 0.9 });
  const glass = std({ name: "Cam", color: 0xe6ecec, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false });
  const gold = goldMat();
  const led = ledMat();

  const zF = D / 2;
  /* --- alt gövde --- */
  const plinth = 0.08;
  const yTop0 = 0.86,
    yTop1 = 0.89;
  P.box(W - 0.02, plinth, D - 0.06, lowerM, [0, plinth / 2, -0.03]);
  P.box(W, yTop0 - plinth, D - 0.03, lowerM, [0, (plinth + yTop0) / 2, -0.015]);
  P.box(W - 0.05, yTop0 - plinth - 0.02, 0.004, gapMat, [0, (plinth + yTop0) / 2, zF - 0.022]);
  P.box(W, yTop1 - yTop0, D, topM, [0, (yTop0 + yTop1) / 2, 0], undefined, 0.004);
  const side = 0.025;
  const sideDoorW = 0.455,
    midW = 0.62,
    gp = 0.01;
  const yL0 = plinth + 0.01,
    yL1 = yTop0 - 0.012;
  const hL = yL1 - yL0;
  const cyL = (yL0 + yL1) / 2;
  const zL = zF - 0.008; // ön yüz
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - side - sideDoorW / 2);
    shakerDoor(P, lowerM, x, cyL, sideDoorW, hL, zL, 0.06);
    knob(P, gold, x - s * (sideDoorW / 2 - 0.035), cyL + 0.1, zL + 0.007, 0.011);
  }
  const drH = (hL - 2 * gp) / 3;
  for (let i = 0; i < 3; i++) {
    const y = yL0 + drH / 2 + i * (drH + gp);
    shakerDoor(P, lowerM, 0, y, midW, drH, zL, 0.045);
    barHandle(P, gold, 0, y + 0.02, zL + 0.007, 0.13, false, 0.0045, 0.022);
  }

  /* --- üst gövde (sığ) --- */
  const dU = 0.36;
  const zUF = -D / 2 + dU; // üst ön yüz
  const zUc = -D / 2 + dU / 2;
  const yU0 = yTop1;
  const hU = H - yU0;
  const towerW = 0.34;
  // yan dış paneller + üst alınlık + arka
  P.box(0.03, hU, dU, upperM, [-W / 2 + 0.015, yU0 + hU / 2, zUc]);
  P.box(0.03, hU, dU, upperM, [W / 2 - 0.015, yU0 + hU / 2, zUc]);
  P.box(W - 0.06, 0.14, dU, upperM, [0, H - 0.07, zUc]);
  P.box(W - 0.06, hU, 0.02, nicheM, [0, yU0 + hU / 2, -D / 2 + 0.01]);

  // kuleler
  for (const s of [-1, 1]) {
    const cx = s * (W / 2 - 0.03 - (towerW - 0.03) / 2);
    const tw = towerW - 0.03;
    // kule iç yan duvarı (nişe bakan)
    P.box(0.03, hU - 0.14, dU, upperM, [cx - s * (tw / 2 + 0.015), yU0 + (hU - 0.14) / 2, zUc]);
    // küçük çekmece
    const yd0 = yU0 + 0.006,
      yd1 = yU0 + 0.1;
    P.box(tw - 0.006, yd1 - yd0, 0.02, upperM, [cx, (yd0 + yd1) / 2, zUF - 0.01]);
    knob(P, gold, cx, (yd0 + yd1) / 2, zUF, 0.009);
    // iç: nervürlü arka, raflar, LED
    const yi0 = yd1 + 0.01,
      yi1 = H - 0.14;
    P.box(tw, 0.02, dU - 0.02, upperM, [cx, yd1 + 0.01, zUc + 0.01]);
    flutes(P, nicheM, cx - tw / 2 + 0.01, cx + tw / 2 - 0.01, yi0, yi1, -D / 2 + 0.02, 0.006, 0.02);
    for (const sy of [1.2, 1.47, 1.76, 2.05]) {
      pane(P, glass, tw - 0.01, dU - 0.06, [cx, sy, zUc], 0.0);
      P.box(tw - 0.01, 0.008, dU - 0.06, glass, [cx, sy, zUc], undefined, 0);
      P.box(tw - 0.04, 0.005, 0.01, led, [cx, sy - 0.008, zUF - 0.06]);
    }
    // kemerli cam kapak: dikdörtgen kapak içinde kemer cam açıklığı
    const dy0 = yd1 + 0.008,
      dy1 = H - 0.143;
    const dw = tw - 0.006;
    const door = new THREE.Shape();
    door.moveTo(cx - dw / 2, dy0);
    door.lineTo(cx + dw / 2, dy0);
    door.lineTo(cx + dw / 2, dy1);
    door.lineTo(cx - dw / 2, dy1);
    door.lineTo(cx - dw / 2, dy0);
    const ow = dw - 0.09;
    const hole = archPath(new THREE.Path(), cx, dy0 + 0.05, ow, dy1 - 0.05);
    door.holes.push(hole);
    P.add(upperM, extrude(door, 0.02, zUF - 0.02, 0.002, 28));
    const gl = archPath(new THREE.Shape(), cx, dy0 + 0.05, ow + 0.01, dy1 - 0.045);
    P.add(glass, extrude(gl, 0.004, zUF - 0.012, 0, 28));
    // kemer içi LED kavisi
    const ledArc = new THREE.TorusGeometry(ow / 2 - 0.006, 0.003, 4, 24, Math.PI);
    ledArc.translate(cx, dy1 - 0.05 - ow / 2, zUF - 0.035);
    P.add(led, ledArc);
    knob(P, gold, cx - s * (dw / 2 - 0.03), dy0 + 0.04, zUF, 0.009);
  }

  // orta niş: kemerli ön ayna + kemer tüneli + nervürlü arka + raflar
  const nX0 = -W / 2 + towerW + 0.03;
  const nX1 = -nX0;
  const nW = nX1 - nX0; // ön ayna genişliği
  const aW = nW - 0.14; // kemer açıklığı
  const aTop = H - 0.2;
  const front = archFrame(yU0, nW, H - 0.14, aW, aTop, true);
  P.add(upperM, extrude(front, 0.03, zUF - 0.03, 0.003, 32));
  // kemer tüneli (iç yüzey): ince halka şekli derinlik boyunca
  const tun = archFrame(yU0, aW + 0.002, aTop + 0.001, aW - 0.03, aTop - 0.015);
  P.add(upperM, extrude(tun, dU - 0.05, -D / 2 + 0.02, 0, 32));
  // nervürlü arka (kemer biçiminde kesilmiş)
  const rA = (aW - 0.03) / 2;
  const ycA = aTop - 0.015 - rA;
  const topFn = (x: number) => (Math.abs(x) < rA ? ycA + Math.sqrt(rA * rA - x * x) - 0.004 : ycA);
  flutes(P, nicheM, -rA + 0.004, rA - 0.004, yU0, topFn, -D / 2 + 0.022, 0.0055, 0.019);
  // açık raflar + LED
  for (const sy of [1.245, 1.52]) {
    P.box(aW - 0.03, 0.03, dU - 0.06, upperM, [0, sy, zUc - 0.01], undefined, 0.004);
    P.box(aW - 0.08, 0.005, 0.01, led, [0, sy - 0.018, zUF - 0.1]);
  }
  return P.flush(g, D);
}

/* ------------------------------------------------------------------ */
/* VC-6 · Laren Vitrin — 150 × 165 × 40 cm                             */
/* ------------------------------------------------------------------ */
/*
 * Meşe gövde, ön köşeler yuvarlak; yanlarda ve köşe kavislerinde dikey
 * nervürler. Ortada çıtalı (2×5 bölmeli) iki cam kapak, sivri uçlu ince
 * pirinç kulplar; içte raflar. Altta yuvarlak köşeli baza.
 */
function buildLaren(tx: TexSet) {
  const W = 1.5,
    H = 1.65,
    D = 0.4;
  const g = new THREE.Group();
  g.name = "VC-6 Laren Vitrin";
  const P = new Parts();

  const oak = woodMat("Meşe", tx, "oak", 0xfff0dc, 0.66);
  const oakIn = tintClone(oak, "Meşe iç", 0xe6caa6);
  const glass = std({ name: "Cam", color: 0xe8eeee, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.14, depthWrite: false });
  const brass = std({ name: "Pirinç", color: 0xc8a25a, metalness: 0.9, roughness: 0.3 });
  const tex = (ou = 0, ov = 0, rotate = false): UVOpts => ({ meters: 1.1, ou, ov, rotate });

  const R = 0.16; // ön köşe yarıçapı
  const base = 0.03;
  const yb = base,
    yt = H;
  const zF = D / 2;

  // plan şekli: arka köşeler düz, ön köşeler yuvarlak
  const plan = (inset: number) => {
    const s = new THREE.Shape();
    const x0 = -W / 2 + inset,
      x1 = W / 2 - inset,
      z0 = -D / 2 + inset,
      z1 = D / 2 - inset;
    const r = R - inset;
    // şekil düzleminde (x, -z) kullanılır; sonra rotateX(-90°) ile yatırılır → y=+z düzlemi
    s.moveTo(x0, -z0);
    s.lineTo(x0, -(z1 - r));
    s.absarc(x0 + r, -(z1 - r), r, Math.PI, Math.PI * 1.5, false);
    s.lineTo(x1 - r, -z1);
    s.absarc(x1 - r, -(z1 - r), r, -Math.PI / 2, 0, false);
    s.lineTo(x1, -z0);
    s.lineTo(x0, -z0);
    return s;
  };
  const slab = (inset: number, y0: number, h: number, mat: M, uv: UVOpts) => {
    const geo = extrude(plan(inset), h, 0, Math.min(0.004, h / 3), 24);
    geo.rotateX(-Math.PI / 2); // şekil z → yükseklik
    geo.translate(0, y0, 0);
    P.add(mat, geo, uv);
  };
  // baza ve üst tabla
  slab(0.012, 0, base, oak, tex(0.2, 0.1, true));
  slab(0, H - 0.028, 0.028, oak, tex(0.5, 0.3, true));
  slab(0, yb, 0.02, oak, tex(0.1, 0.6, true));

  // yan kolonlar: köşe kavisi + ön şerit + yan yüz boyunca nervürler
  const rr = 0.0095;
  const pitch = 0.021;
  const colTop = H - 0.028;
  const doorX = 0.515; // kapak alanı yarı genişliği
  for (const s of [-1, 1]) {
    // gövde dolgu (nervürlerin arkası)
    P.box(W / 2 - doorX - 0.005, colTop - yb, D - R, oak, [s * ((W / 2 + doorX) / 2 + 0.0025 - 0.005), (yb + colTop) / 2, -R / 2 + 0.0], tex(0.3 * s, 0));
    const cyl = new THREE.CylinderGeometry(R - rr, R - rr, colTop - yb, 20, 1, true, s < 0 ? -Math.PI / 2 : 0, Math.PI / 2);
    cyl.translate(s * (W / 2 - R), (yb + colTop) / 2, zF - R);
    P.add(oak, cyl, tex());
    // ön şerit (köşe ile kapak arası)
    P.box(W / 2 - R - doorX, colTop - yb, 0.03, oak, [s * ((W / 2 - R + doorX) / 2), (yb + colTop) / 2, zF - rr - 0.015], tex(s * 0.2, 0));
    const ribs = (x: number, z: number, nx: number, nz: number) => {
      const c = new THREE.CylinderGeometry(rr, rr, colTop - yb - 0.004, 6, 1, false);
      void nx;
      void nz;
      c.translate(x, (yb + colTop) / 2, z);
      P.add(oak, c, tex(x * 3, 0));
    };
    // köşe kavisi
    const arcLen = (Math.PI / 2) * (R - rr);
    const na = Math.round(arcLen / pitch);
    for (let k = 0; k <= na; k++) {
      const a = (k / na) * (Math.PI / 2); // 0: ön, π/2: yan
      const x = s * (W / 2 - R + (R - rr) * Math.sin(a));
      const z = zF - R + (R - rr) * Math.cos(a);
      ribs(x, z, Math.sin(a) * s, Math.cos(a));
    }
    // ön şerit nervürleri
    for (let x = W / 2 - R - pitch; x > doorX + 0.006; x -= pitch) ribs(s * x, zF - rr, 0, 1);
    // yan yüz nervürleri
    for (let z = zF - R - pitch; z > -D / 2 + 0.012; z -= pitch) ribs(s * (W / 2 - rr), z, s, 0);
  }
  // arka panel ve iç
  P.box(2 * doorX, colTop - yb, 0.018, oakIn, [0, (yb + colTop) / 2, -D / 2 + 0.009], tex(0.1, 0.2));
  // raflar çıta hizalarında (kapak ölçüleri aşağıda; burada aynı formül)
  {
    const fy0 = yb + 0.02 + 0.038,
      fih = colTop - 0.032 - 0.038 - fy0;
    for (let k = 1; k < 5; k++) {
      const y = fy0 + (fih * k) / 5;
      P.box(2 * doorX - 0.01, 0.018, D - 0.08, oakIn, [0, y, -0.03], tex(0.3, y, true));
      // iç çekmece önü (alttan 2. bölmenin üst kısmında görünür)
      if (k === 2) P.box(2 * doorX - 0.02, 0.1, 0.018, oakIn, [0, y - 0.06, zF - 0.07], tex(0.7, 0.1, true));
    }
  }
  // üst kayıt
  P.box(2 * doorX, 0.03, 0.03, oak, [0, colTop - 0.015, zF - 0.015], tex(0.2, 0.9, true));

  // kapaklar: çerçeve + 2×5 çıtalı cam
  const dy0 = yb + 0.02,
    dy1 = colTop - 0.032;
  const dh = dy1 - dy0;
  const dcy = (dy0 + dy1) / 2;
  const dw = doorX - 0.004;
  const st = 0.038,
    mu = 0.018,
    t = 0.022;
  const zD = zF - t / 2 - 0.006;
  for (const s of [-1, 1]) {
    const cx = s * (doorX / 2 + 0.001);
    P.box(dw, st, t, oak, [cx, dy1 - st / 2, zD], tex(0.1 * s, 0.4, true));
    P.box(dw, st, t, oak, [cx, dy0 + st / 2, zD], tex(0.4 * s, 0.1, true));
    P.box(st, dh - 2 * st, t, oak, [cx - dw / 2 + st / 2, dcy, zD], tex(0.2 * s, 0.5));
    P.box(st, dh - 2 * st, t, oak, [cx + dw / 2 - st / 2, dcy, zD], tex(0.6 * s, 0.3));
    const iw = dw - 2 * st,
      ih = dh - 2 * st;
    P.box(mu, ih, 0.016, oak, [cx, dcy, zD + 0.002], tex(0.8 * s, 0.2));
    for (let k = 1; k < 5; k++) {
      const y = dy0 + st + (ih * k) / 5;
      P.box(iw, mu, 0.016, oak, [cx, y, zD + 0.002], tex(0.35 * s, y, true));
    }
    pane(P, glass, iw + 0.004, ih + 0.004, [cx, dcy, zD - 0.004]);
    // sivri uçlu ince pirinç kulp
    const prof: THREE.Vector2[] = [];
    const L = 0.3;
    for (let k = 0; k <= 12; k++) {
      const v = k / 12;
      prof.push(new THREE.Vector2(0.0035 + 0.0045 * Math.sin(Math.PI * v), -L / 2 + L * v));
    }
    prof.unshift(new THREE.Vector2(0, -L / 2));
    prof.push(new THREE.Vector2(0, L / 2));
    const hx = s * 0.033;
    const lathe = new THREE.LatheGeometry(prof, 12);
    lathe.translate(hx, 0.81, zF + 0.022);
    P.add(brass, lathe);
    for (const dyy of [-0.12, 0.12]) {
      const leg = new THREE.CylinderGeometry(0.003, 0.003, 0.024, 8);
      leg.rotateX(Math.PI / 2);
      leg.translate(hx, 0.81 + dyy, zF + 0.008);
      P.add(brass, leg);
    }
  }

  return P.flush(g, D);
}

/* ------------------------------------------------------------------ */
/* VC-21 · Aroma Kahve Köşesi — 100 × 220 × 55 cm                      */
/* ------------------------------------------------------------------ */
/*
 * Krem kemerli çerçeve gövde; kemerli nişte sıcak tonlu nervürlü meşe
 * arkalık, iki LED'li raf ve altında pirinç fincan askısı; tezgâh; iki
 * kulpsuz çekmece; altta bronz çerçeveli nervürlü cam iki kapak ve
 * içinde LED'li raf; baza altında LED.
 */
function buildAroma(tx: TexSet) {
  const W = 1.0,
    H = 2.2,
    D = 0.55;
  const g = new THREE.Group();
  g.name = "VC-21 Aroma Kahve Köşesi";
  const P = new Parts();

  const cream = std({ name: "Krem membran", color: 0xeee4d6, roughness: 0.5 });
  const wood = woodMat("Sıcak meşe", tx, "oak", 0xffe9cf, 0.7, 0.5);
  wood.emissive = new THREE.Color(0xff9a40);
  wood.emissiveIntensity = 0.08;
  const bronze = std({ name: "Bronz", color: 0x8a6a45, metalness: 0.8, roughness: 0.35 });
  const brass = std({ name: "Pirinç", color: 0xc9a35a, metalness: 0.9, roughness: 0.28 });
  const reeded = std({
    name: "Nervürlü cam",
    map: reededTexture(),
    color: 0xffe8cc,
    roughness: 0.15,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const gapMat = std({ name: "Derz", color: 0x6f5a45, roughness: 0.9 });
  const led = ledMat();

  const zF = D / 2;
  const sw = 0.065; // çerçeve kenar genişliği
  const iW = W - 2 * sw;
  const aTopO = H,
    aTopI = H - sw;

  // kemerli kabuk: dış kemer – iç kemer, tüm derinlik boyunca
  const shell = archFrame(0, W, aTopO, iW, aTopI);
  P.add(cream, extrude(shell, D, -D / 2, 0.004, 36));

  // kemer arkalığı (nervürlü meşe), üst niş
  const yC0 = 0.8,
    yC1 = 0.83;
  const rI = iW / 2;
  const ycI = aTopI - rI;
  const back = archPath(new THREE.Shape(), 0, yC1 - 0.01, iW, aTopI);
  P.add(wood, extrude(back, 0.015, -D / 2 + 0.005, 0, 48), { meters: 1.2 });
  const topFn = (x: number) => ycI + Math.sqrt(Math.max(0, rI * rI - x * x)) - 0.01;
  flutes(P, wood, -rI + 0.006, rI - 0.006, yC1, topFn, -D / 2 + 0.02, 0.007, 0.022, { meters: 1.2 });

  // tezgâh (alt dolabın üstü)
  P.box(iW, yC1 - yC0, D - 0.02, cream, [0, (yC0 + yC1) / 2, -0.01], undefined, 0.004);
  // raflar + LED + fincan askısı
  const shelfD = 0.3;
  const zS = -D / 2 + 0.02 + shelfD / 2;
  for (const sy of [1.3, 1.56]) {
    P.box(iW, 0.03, shelfD, cream, [0, sy, zS], undefined, 0.004);
    P.box(iW - 0.04, 0.005, 0.01, led, [0, sy - 0.018, zS + shelfD / 2 - 0.03]);
  }
  // askı çubuğu ve kancalar (alttaki rafın altında)
  const ry = 1.24;
  const rz = zS + shelfD / 2 - 0.05;
  const rod = new THREE.CylinderGeometry(0.005, 0.005, iW - 0.08, 10);
  rod.rotateZ(Math.PI / 2);
  rod.translate(0, ry, rz);
  P.add(brass, rod);
  for (const sx of [-1, 1]) {
    const hold = new THREE.CylinderGeometry(0.004, 0.004, 0.045, 8);
    hold.translate(sx * (iW / 2 - 0.06), ry + 0.0225, rz);
    P.add(brass, hold);
  }
  for (let k = 0; k < 4; k++) {
    const x = -0.27 + k * 0.18;
    const hook = new THREE.TorusGeometry(0.012, 0.0025, 6, 12, Math.PI * 1.3);
    hook.rotateZ(Math.PI * 0.85);
    hook.rotateY(Math.PI / 2);
    hook.translate(x, ry - 0.02, rz);
    P.add(brass, hook);
    const stem = new THREE.CylinderGeometry(0.0025, 0.0025, 0.012, 6);
    stem.translate(x, ry - 0.007, rz);
    P.add(brass, stem);
  }
  // kemer içi LED şeridi (iç yüzeyin ön kenarında)
  const ledArc = new THREE.TorusGeometry(rI - 0.004, 0.004, 4, 32, Math.PI);
  ledArc.translate(0, ycI, zF - 0.06);
  P.add(led, ledArc);
  for (const s of [-1, 1]) P.box(0.008, ycI - yC1 - 0.02, 0.012, led, [s * (rI - 0.004), (ycI + yC1) / 2, zF - 0.06]);

  // alt gövde: iç dolgu + derz
  P.box(iW, yC0, 0.02, gapMat, [0, yC0 / 2, -D / 2 + 0.03]);
  // çekmeceler (kulpsuz)
  const dz = zF - 0.012;
  const dr = [
    [0.66, 0.795],
    [0.52, 0.655],
  ];
  for (const [a, b] of dr) P.box(iW - 0.006, b - a, 0.022, cream, [0, (a + b) / 2, dz]);
  P.box(iW, 0.66 - 0.52 + 0.14, 0.004, gapMat, [0, 0.66, dz - 0.013]);
  // cam kapaklı alt bölme: iç, raf, LED
  const yG0 = 0.045,
    yG1 = 0.515;
  P.box(iW, yG1 - yG0, 0.012, wood, [0, (yG0 + yG1) / 2, -D / 2 + 0.03], { meters: 1.2 });
  P.box(iW, 0.012, D - 0.06, wood, [0, yG0 + 0.006, -0.01], { meters: 1.2, rotate: true });
  P.box(iW - 0.01, 0.015, D - 0.12, wood, [0, 0.29, -0.04], { meters: 1.2, rotate: true });
  P.box(iW - 0.03, 0.005, 0.01, led, [0, 0.28, zF - 0.1]);
  P.box(iW - 0.03, 0.005, 0.01, led, [0, yG1 - 0.012, zF - 0.06]);
  P.box(iW, yG1 - yG0, 0.004, gapMat, [0, (yG0 + yG1) / 2, -D / 2 + 0.037]);
  for (const s of [-1, 1]) P.box(0.004, yG1 - yG0, D - 0.06, wood, [s * (iW / 2 - 0.002), (yG0 + yG1) / 2, -0.01]);
  const gw = iW / 2 - 0.003;
  const fb = 0.018;
  for (const s of [-1, 1]) {
    const cx = s * (iW / 4);
    const cy = (yG0 + yG1) / 2;
    const h = yG1 - yG0;
    const z = zF - 0.022;
    P.box(gw, fb, 0.02, bronze, [cx, yG1 - fb / 2, z], undefined, 0.002);
    P.box(gw, fb, 0.02, bronze, [cx, yG0 + fb / 2, z], undefined, 0.002);
    P.box(fb, h - 2 * fb, 0.02, bronze, [cx - gw / 2 + fb / 2, cy, z], undefined, 0.002);
    P.box(fb, h - 2 * fb, 0.02, bronze, [cx + gw / 2 - fb / 2, cy, z], undefined, 0.002);
    const pg = new THREE.BoxGeometry(gw - 2 * fb + 0.004, h - 2 * fb + 0.004, 0.005);
    pg.translate(cx, cy, z);
    P.add(reeded, pg, { meters: 0.12 });
  }
  // baza altı LED
  P.box(iW - 0.04, 0.005, 0.01, led, [0, 0.006, zF - 0.03]);
  return P.flush(g, D);
}

/* ------------------------------------------------------------------ */
/* VC-31 · Majesta Bordo Kahve Köşesi — 130 × 220 × 50 cm              */
/* ------------------------------------------------------------------ */
/*
 * Bordo lake, kademeli silmeli kemer çerçeve; mermer arkalık; kemere
 * oturan 4 cam kapaklı üst vitrin (dış kapakların üstü kavisli), cam raf,
 * LED; granit/mermer tezgâh; altta 4 çerçeveli kapak ve çift altın kulp.
 */
function buildMajesta() {
  const W = 1.3,
    H = 2.2,
    D = 0.5;
  const g = new THREE.Group();
  g.name = "VC-31 Majesta Bordo Kahve Köşesi";
  const P = new Parts();

  const bordo = std({ name: "Bordo lake", color: 0x6c2132, roughness: 0.32 });
  const marbleTex = marbleTexture(7);
  const marble = std({ name: "Mermer", map: marbleTex, roughness: 0.25, emissive: 0xffa060, emissiveIntensity: 0.04 });
  const counter = std({ name: "Granit tezgâh", map: marbleTex, roughness: 0.2 });
  const glass = std({ name: "Cam", color: 0xeef2f2, roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.15, depthWrite: false });
  const gapMat = std({ name: "Derz", color: 0x220a0f, roughness: 0.9 });
  const gold = goldMat();
  const led = ledMat();

  const zF = D / 2;
  const sw = 0.1; // çerçeve genişliği
  const iW = W - 2 * sw;
  const rO = W / 2;
  const ycA = H - rO; // kemer merkezi

  // kabuk: dış kemer – iç kemer
  const shell = archFrame(0, W, H, iW, H - sw);
  P.add(bordo, extrude(shell, D - 0.02, -D / 2, 0.003, 36));
  // kademeli silmeler (önde iki halka)
  const ring = (w0: number, top0: number, w1: number, top1: number, depth: number, y0: number) => {
    const s = archFrame(y0, w0, top0, w1, top1);
    return extrude(s, depth, zF - 0.02, 0.003, 36);
  };
  P.add(bordo, ring(W - 0.012, H - 0.006, W - 0.07, H - 0.035, 0.02, 0.09));
  P.add(bordo, ring(W - 0.1, H - 0.05, iW + 0.004, H - sw + 0.002, 0.012, 0.09));
  // taban blokları
  for (const s of [-1, 1]) P.box(sw + 0.004, 0.09, D, bordo, [s * (W / 2 - sw / 2), 0.045, 0], undefined, 0.003);

  // mermer arkalık
  const back = archPath(new THREE.Shape(), 0, 0.05, iW, H - sw);
  const bg = extrude(back, 0.012, -D / 2 + 0.008, 0, 48);
  // UV: metre cinsinden → 1 karo ≈ 1.1 m
  const uv = bg.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.1 + 0.5, uv.getY(i) / 1.1);
  P.add(marble, bg);

  /* alt dolap */
  const plinth = 0.09;
  const yT0 = 0.83,
    yT1 = 0.86;
  P.box(iW, plinth, D - 0.06, bordo, [0, plinth / 2, -0.03]);
  P.box(iW, yT0 - plinth, D - 0.04, bordo, [0, (plinth + yT0) / 2, -0.02]);
  P.box(iW - 0.01, yT0 - plinth - 0.01, 0.004, gapMat, [0, (plinth + yT0) / 2, zF - 0.042]);
  const ctr = new THREE.BoxGeometry(iW + 0.02, yT1 - yT0, D - 0.02);
  ctr.translate(0, (yT0 + yT1) / 2, -0.01 + 0.0);
  P.add(counter, ctr, { meters: 1.3, ou: 0.5, ov: 0.5 });
  const dw = iW / 4;
  const yd0 = plinth + 0.006,
    yd1 = yT0 - 0.008;
  const zL = zF - 0.02;
  for (let i = 0; i < 4; i++) {
    const x = -iW / 2 + dw / 2 + i * dw;
    shakerDoor(P, bordo, x, (yd0 + yd1) / 2, dw - 0.004, yd1 - yd0, zL, 0.05);
    // kulplar çift birleşimine yakın
    const sx = i % 2 === 0 ? 1 : -1;
    P.box(0.012, 0.17, 0.012, gold, [x + sx * (dw / 2 - 0.045), yd1 - 0.15, zL + 0.03], undefined, 0.003);
    for (const dy of [-0.065, 0.065]) {
      const leg = new THREE.CylinderGeometry(0.004, 0.004, 0.026, 8);
      leg.rotateX(Math.PI / 2);
      leg.translate(x + sx * (dw / 2 - 0.045), yd1 - 0.15 + dy, zL + 0.013);
      P.add(gold, leg);
    }
  }

  /* üst vitrin: kemere oturan gövde */
  const dU = 0.3;
  const zUF = -D / 2 + 0.02 + dU;
  const yU0 = 1.17;
  const rU = iW / 2 - 0.035;
  const ycU = ycA; // aynı merkez
  const topAt = (x: number, r: number) => ycU + Math.sqrt(Math.max(0, r * r - x * x));
  const xU = iW / 2 - 0.035;
  // vitrin kabuğu: dış (kemer) – iç
  const uOuter = archPath(new THREE.Shape(), 0, yU0, 2 * xU, ycU + rU);
  const t = 0.022;
  uOuter.holes.push(archPath(new THREE.Path(), 0, yU0 + t, 2 * (xU - t), ycU + rU - t));
  P.add(bordo, extrude(uOuter, dU, -D / 2 + 0.02, 0.002, 36));
  // alt LED (tezgâhı aydınlatır) ve kemer LED
  P.box(2 * xU - 0.06, 0.006, 0.012, led, [0, yU0 - 0.004, zUF - 0.05]);
  const la = new THREE.TorusGeometry(rU - t - 0.004, 0.004, 4, 40, Math.PI);
  la.translate(0, ycU, zUF - 0.06);
  P.add(led, la);
  for (const s of [-1, 1]) P.box(0.008, ycU - yU0 - t, 0.012, led, [s * (xU - t - 0.004), (ycU + yU0) / 2, zUF - 0.06]);
  // cam raflar
  for (const sy of [1.47, 1.75]) {
    const half = sy > ycU ? Math.sqrt(Math.max(0, (rU - t) ** 2 - (sy - ycU) ** 2)) : xU - t;
    P.box(2 * half - 0.004, 0.008, dU - 0.06, glass, [0, sy, zUF - dU / 2 - 0.01], undefined, 0);
  }
  // 4 cam kapak: üst kenar kemeri izler
  const fw = 0.03;
  const doorW = (2 * xU) / 4;
  for (let i = 0; i < 4; i++) {
    const a = -xU + i * doorW + 0.002,
      b = a + doorW - 0.004;
    const yb = yU0 + 0.002;
    const outline = (x0: number, x1: number, y0: number, off: number) => {
      const s = new THREE.Shape();
      s.moveTo(x0, y0);
      s.lineTo(x1, y0);
      const N = 16;
      for (let k = 0; k <= N; k++) {
        const x = x1 - ((x1 - x0) * k) / N;
        s.lineTo(x, topAt(x, rU - 0.002) - off);
      }
      s.lineTo(x0, y0);
      return s;
    };
    const outer = outline(a, b, yb, 0);
    const holeS = outline(a + fw, b - fw, yb + fw, fw);
    const hole = new THREE.Path(holeS.getPoints());
    outer.holes.push(hole);
    P.add(bordo, extrude(outer, 0.022, zUF, 0.002, 12));
    P.add(glass, extrude(outline(a + fw - 0.003, b - fw + 0.003, yb + fw - 0.003, fw - 0.003), 0.004, zUF + 0.008, 0, 12));
  }
  return P.flush(g, D);
}

/* ------------------------------------------------------------------ */
/* VC-002 · Nostalgia TV Bar — 80 × 85 × 35 cm                         */
/* ------------------------------------------------------------------ */
/*
 * Ceviz kaplama, eski televizyon biçimli gövde; sivrilen dört ayak ve
 * alt kuşak; krem ekran çerçevesi içinde yuvarlak "tüp" açıklık (şişe
 * bölmesi, çizgili arkalık); sağda hoparlör ızgarası ve düğmeli kontrol
 * paneli; yan yüzde yuvarlak düğme.
 */
function buildNostalgia(tx: TexSet) {
  const W = 0.8,
    H = 0.85,
    D = 0.35;
  const g = new THREE.Group();
  g.name = "VC-002 Nostalgia TV Bar";
  const P = new Parts();

  const walnut = woodMat("Ceviz", tx, "walnut", 0xd8a888, 0.5);
  const creamM = std({ name: "Krem bakalit", color: 0xece2cc, roughness: 0.4 });
  const dark = std({ name: "Koyu iç", color: 0x2a1a12, roughness: 0.8 });
  const stripes = canvasTexture(256, 64, (ctx, w, h) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? "#6b4526" : "#c79a5c";
      ctx.fillRect((i * w) / 8, 0, w / 8, h);
    }
  });
  stripes.userData.mimeType = "image/jpeg";
  const backM = std({ name: "Çizgili arkalık", map: stripes, roughness: 0.6, emissive: 0x3a2410, emissiveIntensity: 0.2 });
  const brass = std({ name: "Pirinç", color: 0xc5a160, metalness: 0.85, roughness: 0.32 });
  const knobM = std({ name: "Siyah düğme", color: 0x151312, roughness: 0.35 });
  const tex = (ou: number, ov: number, rotate = false): UVOpts => ({ meters: 0.9, ou, ov, rotate });

  const legH = 0.27;
  const y0 = legH,
    y1 = H;
  const bh = y1 - y0;
  const bcy = (y0 + y1) / 2;
  const t = 0.02;
  const zF = D / 2;

  // ayaklar: sivrilen kare kesit, hafif açılı
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.CylinderGeometry(0.024, 0.015, legH + 0.01, 4, 1);
      leg.rotateY(Math.PI / 4);
      leg.translate(0, -(legH + 0.01) / 2, 0);
      leg.rotateZ(sx * -0.05);
      leg.rotateX(sz * 0.05);
      const lx = sx * (W / 2 - 0.035 - 0.013),
        lz = sz * (D / 2 - 0.035 - 0.013);
      leg.translate(lx, legH + 0.0105, lz);
      P.add(walnut, leg, tex(sx * 0.3, sz * 0.2));
    }
  }
  // alt kuşak
  P.box(W - 0.1, 0.035, 0.018, walnut, [0, legH - 0.0175, zF - 0.06], tex(0.1, 0.2, true));
  P.box(W - 0.1, 0.035, 0.018, walnut, [0, legH - 0.0175, -zF + 0.06], tex(0.4, 0.2, true));

  // gövde kabuğu
  P.box(W, t, D, walnut, [0, y1 - t / 2, 0], tex(0.1, 0.5, true), 0.004);
  P.box(W, t, D, walnut, [0, y0 + t / 2, 0], tex(0.3, 0.1, true), 0.004);
  for (const s of [-1, 1]) P.box(t, bh - 2 * t, D, walnut, [s * (W / 2 - t / 2), bcy, 0], tex(s * 0.2, 0.3), 0.003);
  P.box(W - 2 * t, bh - 2 * t, 0.012, walnut, [0, bcy, -D / 2 + 0.006], tex(0.6, 0.2));

  // ön yüz düzeni
  const fl = -W / 2 + t,
    fr = W / 2 - t;
  const bzX0 = -W / 2 + 0.09,
    bzX1 = -W / 2 + 0.675;
  const bzY0 = y0 + 0.05,
    bzY1 = y1 - 0.025;
  const zFace = zF - 0.004;
  // sol dikme, sağ panel, üst ve alt kayıt (gövdeye gömülü ön yüz)
  P.box(bzX0 - fl, bh - 2 * t, 0.02, walnut, [(fl + bzX0) / 2, bcy, zFace - 0.01], tex(0.1, 0.4));
  P.box(fr - bzX1, bh - 2 * t, 0.02, walnut, [(fr + bzX1) / 2, bcy, zFace - 0.01], tex(0.7, 0.2));
  P.box(bzX1 - bzX0, y1 - t - bzY1, 0.02, walnut, [(bzX0 + bzX1) / 2, (y1 - t + bzY1) / 2, zFace - 0.01], tex(0.3, 0.8, true));
  P.box(bzX1 - bzX0, bzY0 - y0 - t, 0.02, walnut, [(bzX0 + bzX1) / 2, (bzY0 + y0 + t) / 2, zFace - 0.01], tex(0.2, 0.9, true));
  // pirinç ince çizgi (ekranın altı)
  P.box(bzX1 - bzX0, 0.004, 0.004, brass, [(bzX0 + bzX1) / 2, bzY0 - 0.012, zFace + 0.001], undefined, 0);
  // sol dikmenin ön kenar çizgisi (ayrı kapak hissi)
  P.box(0.003, bh - 2 * t, 0.004, dark, [bzX0 - 0.004, bcy, zFace + 0.001], undefined, 0);

  // ekran çerçevesi: krem plaka + yuvarlak tüp açıklık + içe eğimli tünel
  const bzW = bzX1 - bzX0,
    bzH = bzY1 - bzY0;
  const bzCx = (bzX0 + bzX1) / 2,
    bzCy = (bzY0 + bzY1) / 2;
  const tubeShape = <T extends THREE.Path>(p: T, w: number, h: number) => {
    // hafif bombeli kenarlı yuvarlak dikdörtgen (CRT)
    const N = 96;
    const n = 5; // süperelips üssü
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * Math.PI * 2;
      const c = Math.cos(a),
        s = Math.sin(a);
      const x = bzCx + (w / 2) * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
      const y = bzCy + (h / 2) * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
      if (k === 0) p.moveTo(x, y);
      else p.lineTo(x, y);
    }
    return p;
  };
  const oW = bzW - 0.04,
    oH = bzH - 0.04;
  const plate = roundRectPath(new THREE.Shape(), bzCx, bzCy, bzW, bzH, 0.01);
  plate.holes.push(tubeShape(new THREE.Path(), oW, oH));
  P.add(creamM, extrude(plate, 0.02, zFace - 0.016, 0.003, 12));
  // tünel: dışta geniş, içte daralan iki kademe
  const t1 = tubeShape(new THREE.Shape(), oW + 0.002, oH + 0.002);
  t1.holes.push(tubeShape(new THREE.Path(), oW - 0.03, oH - 0.03));
  P.add(creamM, extrude(t1, 0.012, zFace - 0.028, 0.004, 12));
  const t2 = tubeShape(new THREE.Shape(), oW - 0.028, oH - 0.028);
  t2.holes.push(tubeShape(new THREE.Path(), oW - 0.036, oH - 0.036));
  P.add(creamM, extrude(t2, 0.04, zFace - 0.07, 0, 12));

  // iç bölme: çizgili arkalık, koyu yanlar/tavan, ceviz taban
  const ix0 = bzX0 + 0.01,
    ix1 = bzX1 - 0.01;
  const iy0 = y0 + t,
    iy1 = y1 - t;
  const back = new THREE.BoxGeometry(ix1 - ix0, iy1 - iy0, 0.004);
  back.translate((ix0 + ix1) / 2, (iy0 + iy1) / 2, -D / 2 + 0.014);
  P.add(backM, back, { meters: 0.11 });
  P.box(ix1 - ix0, 0.012, D - 0.06, walnut, [(ix0 + ix1) / 2, bzY0 + 0.02, -0.02], tex(0.2, 0.4, true));
  P.box(0.006, iy1 - iy0, D - 0.06, dark, [ix0, (iy0 + iy1) / 2, -0.02]);
  P.box(0.006, iy1 - iy0, D - 0.06, dark, [ix1, (iy0 + iy1) / 2, -0.02]);
  P.box(ix1 - ix0, 0.006, D - 0.06, dark, [(ix0 + ix1) / 2, iy1 - 0.003, -0.02]);

  // hoparlör ızgarası: dikey koyu yarıklar
  const gx0 = bzX1 + 0.012,
    gx1 = fr - 0.012;
  const gy0 = y1 - t - 0.2,
    gy1 = y1 - t - 0.015;
  P.box(gx1 - gx0, gy1 - gy0, 0.004, dark, [(gx0 + gx1) / 2, (gy0 + gy1) / 2, zFace + 0.0005], undefined, 0);
  const ns = 9;
  for (let k = 0; k <= ns; k++) {
    const x = gx0 + ((gx1 - gx0) * k) / ns;
    P.box(0.0045, gy1 - gy0, 0.008, walnut, [x, (gy0 + gy1) / 2, zFace + 0.003], tex(k * 0.1, 0.3), 0);
  }
  // kontrol paneli: krem plaka + düğmeler
  const cpW = 0.04,
    cpH = 0.24;
  const cpX = (gx0 + gx1) / 2,
    cpY = gy0 - 0.03 - cpH / 2;
  P.box(cpW, cpH, 0.008, creamM, [cpX, cpY, zFace + 0.004], undefined, 0.002);
  P.box(cpW - 0.012, cpH - 0.012, 0.002, brass, [cpX, cpY, zFace + 0.0085], undefined, 0);
  const knobYs = [0.095, 0.065, 0.02, -0.005, -0.03, -0.055, -0.08, -0.1];
  knobYs.forEach((dy, k) => {
    const r = k < 2 ? 0.0065 : 0.005;
    const c = new THREE.CylinderGeometry(r, r * 1.1, 0.012, 14);
    c.rotateX(Math.PI / 2);
    c.translate(cpX + (k < 2 ? 0 : 0.004), cpY + dy, zFace + 0.015);
    P.add(knobM, c);
  });
  // yan yüzde yuvarlak düğme (sol)
  const sk = new THREE.CylinderGeometry(0.011, 0.012, 0.012, 16);
  sk.rotateZ(Math.PI / 2);
  sk.translate(-W / 2 - 0.006 + 0.0, y1 - 0.09, zF - 0.06);
  P.add(walnut, sk, tex(0, 0));

  return P.flush(g, D);
}

export const builders: Record<string, (tx: TexSet) => THREE.Group> = {
  "vera-gardirop": buildVera,
  "mira-gardirop": buildMira,
  "terra-gardirop": buildTerra,
  "elora-cok-amacli-dolap": buildElora,
  "laren-vitrin": buildLaren,
  "aroma-kahve-kosesi": buildAroma,
  "majesta-bordo-kahve-kosesi": buildMajesta,
  "nostalgia-tv-bar": buildNostalgia,
};
