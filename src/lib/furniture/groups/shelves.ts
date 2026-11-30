/**
 * Raflar grubu: Kelebek Kitaplık, Kelebek Raf, Balon Raf, Orbis Sehpa,
 * Tropikal Desenli Puf.
 *
 * Ölçüler metre; orijin taban merkezinde (y = 0 zemin); ön yüz +Z.
 * Duvar ürünlerinde arka yüz düzdür (z = -D/2) ve model alt kenarı y = 0'da durur.
 *
 * Organik dış hatlar (kelebek kanatları, balon) fotoğraftan piksel koordinatı
 * olarak okunan kontrol noktalarından kübik Bezier eğrileriyle (THREE.Shape)
 * kurulur, örneklenir, katalog ölçüsüne oturtulur ve derinlik boyunca çekilir.
 */
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { THREE, box, canvasTexture, imgTex, mergeGeometries, pbr, projectUV, rng, std, type TexSet, type V3 } from "../kit";

/* ------------------------------------------------------------------ */
/* Ortak yardımcılar                                                   */
/* ------------------------------------------------------------------ */

type V2 = THREE.Vector2;
const v2 = (x: number, y: number) => new THREE.Vector2(x, y);

/** [x, y, köşe?] — köşe işaretli noktada eğri teğeti sıfırlanır (keskin dönüş). */
type CP = [number, number, boolean?];

/**
 * Kapalı Catmull-Rom → kübik Bezier dönüşümüyle yumuşak THREE.Shape.
 * Her iki nokta arası bir bezierCurveTo segmentidir.
 */
function bezierShape(pts: CP[], tension = 1): THREE.Shape {
  const n = pts.length;
  const P = (i: number) => pts[((i % n) + n) % n];
  const s = new THREE.Shape();
  s.moveTo(P(0)[0], P(0)[1]);
  const k = tension / 6;
  for (let i = 0; i < n; i++) {
    const p0 = P(i - 1),
      p1 = P(i),
      p2 = P(i + 1),
      p3 = P(i + 2);
    const c1 = p1[2] ? [p1[0], p1[1]] : [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k];
    const c2 = p2[2] ? [p2[0], p2[1]] : [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k];
    s.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p2[0], p2[1]);
  }
  return s;
}

/** Şekli eşit aralıklı çokgene çevirir (kapanış tekrarını atar). */
function samplePoly(s: THREE.Shape, n: number): V2[] {
  const p = s.getSpacedPoints(n);
  // keskin köşelerde üst üste düşen noktaları ayıkla (sıfır uzunluklu kenar → NaN normal)
  const out: V2[] = [];
  for (const q of p) if (!out.length || out[out.length - 1].distanceTo(q) > 1e-4) out.push(q);
  while (out.length > 2 && out[0].distanceTo(out[out.length - 1]) < 1e-4) out.pop();
  return out;
}

function signedArea(p: V2[]) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i].x * q.y - q.x * p[i].y;
  }
  return a / 2;
}

/** Çokgeni içe doğru d kadar öteler (yumuşak eğriler için gönye yöntemi). */
function offsetInward(p: V2[], d: number): V2[] {
  const ccw = signedArea(p) > 0 ? 1 : -1;
  const n = p.length;
  const out: V2[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n],
      b = p[i],
      c = p[(i + 1) % n];
    const e1 = b.clone().sub(a).normalize();
    const e2 = c.clone().sub(b).normalize();
    const n1 = v2(-e1.y, e1.x).multiplyScalar(ccw);
    const n2 = v2(-e2.y, e2.x).multiplyScalar(ccw);
    const m = n1.clone().add(n2);
    if (m.lengthSq() < 1e-9) m.copy(n1);
    m.normalize();
    const cos = Math.max(0.35, m.dot(n1));
    out.push(b.clone().addScaledVector(m, d / cos));
  }
  // küçük kıvrımlarda oluşabilecek pürüzleri yumuşat
  const sm = out.map((q, i) => {
    const a = out[(i - 1 + n) % n],
      c = out[(i + 1) % n];
    return v2((a.x + 2 * q.x + c.x) / 4, (a.y + 2 * q.y + c.y) / 4);
  });
  return removeLoops(sm);
}

/** Sivri uçlarda öteleme sonucu oluşan küçük ilmekleri keser. */
function removeLoops(p: V2[]): V2[] {
  let pts = p.slice();
  for (let guard = 0; guard < 50; guard++) {
    const n = pts.length;
    let hit: { i: number; j: number; x: V2 } | null = null;
    for (let i = 0; i < n && !hit; i++) {
      const a = pts[i],
        b = pts[(i + 1) % n];
      for (let k = 2; k < n / 2 && !hit; k++) {
        const j = (i + k) % n;
        const e = pts[j],
          f = pts[(j + 1) % n];
        const den = (b.x - a.x) * (f.y - e.y) - (b.y - a.y) * (f.x - e.x);
        if (Math.abs(den) < 1e-14) continue;
        const t = ((e.x - a.x) * (f.y - e.y) - (e.y - a.y) * (f.x - e.x)) / den;
        const u = ((e.x - a.x) * (b.y - a.y) - (e.y - a.y) * (b.x - a.x)) / den;
        if (t > 0 && t < 1 && u > 0 && u < 1) hit = { i, j, x: v2(a.x + t * (b.x - a.x), a.y + t * (b.y - a.y)) };
      }
    }
    if (!hit) break;
    // i+1 … j arasındaki (kısa) ilmeği at, yerine kesişim noktasını koy
    const keep: V2[] = [];
    for (let k = 0; k < n; k++) {
      const rel = (k - hit.i - 1 + n) % n;
      const loopLen = (hit.j - hit.i + n) % n;
      if (rel < loopLen) {
        if (rel === 0) keep.push(hit.x);
        continue;
      }
      keep.push(pts[k]);
    }
    pts = keep;
  }
  return pts;
}

/** Yatay y doğrusunun çokgeni kestiği x aralıkları. */
function scan(p: V2[], y: number): [number, number][] {
  const xs: number[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length];
    if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
      xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
    }
  }
  xs.sort((m, n) => m - n);
  const r: [number, number][] = [];
  for (let i = 0; i + 1 < xs.length; i += 2) r.push([xs[i], xs[i + 1]]);
  return r;
}

/** Çokgeni belirtilen kutuya eşleyen dönüşüm (piksel → metre). */
function pxMap(minx: number, maxx: number, miny: number, maxy: number, W: number, H: number) {
  const cx = (minx + maxx) / 2;
  const sx = W / (maxx - minx);
  const sy = H / (maxy - miny);
  return {
    sx,
    sy,
    x: (px: number) => (px - cx) * sx,
    y: (py: number) => (maxy - py) * sy,
    v: (p: V2) => v2((p.x - cx) * sx, (maxy - p.y) * sy),
  };
}

function bounds(polys: V2[][]) {
  let minx = Infinity,
    maxx = -Infinity,
    miny = Infinity,
    maxy = -Infinity;
  for (const p of polys)
    for (const q of p) {
      minx = Math.min(minx, q.x);
      maxx = Math.max(maxx, q.x);
      miny = Math.min(miny, q.y);
      maxy = Math.max(maxy, q.y);
    }
  return { minx, maxx, miny, maxy };
}

/**
 * Şekli z = z0 … z0 + depth arasında çeker; kenarlar yuvarlatılmış (pah)
 * ama dış hat korunur (bevelOffset = -bevel).
 */
function extrude(shape: THREE.Shape, depth: number, z0: number, bevel: number, uvScale = 1) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });
  g.translate(0, 0, z0 + bevel);
  if (uvScale !== 1) {
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvScale, uv.getY(i) * uvScale);
  }
  return g;
}

/** Kutu geometrisi (birleştirme için konumlanmış, metre ölçekli UV). */
function boxGeo(w: number, h: number, d: number, p: V3, uvMeters = 1, ou = 0, radius = 0.003) {
  const m = box(w, h, d, new THREE.MeshBasicMaterial(), p, { meters: uvMeters, ou, ov: ou * 0.7 }, radius);
  const g = m.geometry.clone();
  g.translate(p[0], p[1], p[2]);
  return g;
}

/** Farklı türdeki geometrileri tek gövdede birleştirir. */
function merge(geos: THREE.BufferGeometry[], recomputeNormals = true) {
  const list = geos.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (!["position", "uv", ...(recomputeNormals ? [] : ["normal"])].includes(k)) n.deleteAttribute(k);
    n.clearGroups();
    return n;
  });
  // aynı köşeleri kaynaştırıp indeksli hale getir → GLB boyutu küçülür
  // (normaller yeniden hesaplanır: pahlar yumuşak geçişli görünür)
  const m = mergeVertices(mergeGeometries(list)!, 1e-5);
  if (recomputeNormals) m.computeVertexNormals();
  return m;
}

/** Açık renk huş/akçaağaç kaplama (meşe normal/pürüzlülük haritalarıyla). */
function birch(name: string, tx: TexSet, color = 0xffffff, emissive = 0x000000, ei = 0) {
  return std({
    name,
    color,
    map: imgTex(tx.shelves_birch_diff, true),
    normalMap: imgTex(tx.oak_nor, false),
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.6,
    metalness: 0,
    emissive,
    emissiveIntensity: ei,
  });
}

const ledMat = () =>
  std({ name: "Sıcak LED", color: 0xffd9a0, emissive: 0xffb45e, emissiveIntensity: 2.6, roughness: 0.4 });

/**
 * Bir kanat (kapalı organik dış hat) için: dış çerçeve (kalın kenar),
 * arka panel, raflar ve raf altı LED şeritleri.
 */
function wingParts(
  outer: V2[],
  D: number,
  rim: number,
  shelvesY: number[],
  out: { rim: THREE.BufferGeometry[]; back: THREE.BufferGeometry[]; shelf: THREE.BufferGeometry[]; led: THREE.BufferGeometry[] },
  opts: { back: number; shelfT: number; bevel: number; uv: number; zBack?: number },
) {
  const zB = opts.zBack ?? -D / 2; // arka yüz (duvar)
  const inner = offsetInward(outer, rim);
  // çerçeve: dış hat – iç delik, tüm derinlik
  const s = new THREE.Shape(outer);
  s.holes.push(new THREE.Path(inner));
  out.rim.push(extrude(s, D, zB, opts.bevel, opts.uv));
  // arka panel: deliğin biraz dışına taşar (çerçeveye gömülü)
  const backPoly = offsetInward(outer, rim * 0.5);
  out.back.push(extrude(new THREE.Shape(backPoly), opts.back, zB, 0, opts.uv));
  // raflar
  const sd = D - opts.back - 0.012;
  const sz = zB + opts.back + sd / 2;
  shelvesY.forEach((y, i) => {
    const a = scan(inner, y + opts.shelfT / 2);
    const b = scan(inner, y - opts.shelfT / 2);
    for (let k = 0; k < Math.min(a.length, b.length); k++) {
      const x0 = Math.min(a[k][0], b[k][0]) - 0.004;
      const x1 = Math.max(a[k][1], b[k][1]) + 0.004;
      out.shelf.push(boxGeo(x1 - x0, opts.shelfT, sd, [(x0 + x1) / 2, y, sz], 0.9, i * 0.31 + x0));
      // raf altı LED (ön kenarın hemen arkasında)
      const lx0 = Math.max(a[k][0], b[k][0]) + 0.02;
      const lx1 = Math.min(a[k][1], b[k][1]) - 0.02;
      if (lx1 - lx0 > 0.05) {
        out.led.push(boxGeo(lx1 - lx0, 0.004, 0.01, [(lx0 + lx1) / 2, y - opts.shelfT / 2 - 0.002, zB + D - 0.03], 1, 0, 0));
      }
    }
  });
  return inner;
}

/* ------------------------------------------------------------------ */
/* VC-22 · Kelebek Kitaplık — 140 × 145 × 24 cm                         */
/* ------------------------------------------------------------------ */

function buildKelebekKitaplik(tx: TexSet) {
  const W = 1.4,
    H = 1.45,
    D = 0.24;
  const g = new THREE.Group();
  g.name = "VC-22 Kelebek Kitaplık";

  const wood = birch("Açık ahşap", tx);
  const backWood = birch("Arka panel ahşap", tx, 0xf4e6d4, 0xffa04a, 0.1);
  const led = ledMat();

  // Sol kanat dış hattı (fotoğraf pikselleri, y aşağı). Üst kanat damla
  // biçiminde gövdeye doğru incelir; dış kenarda bel girintisi; alt kanat yuvarlak.
  const leftPx: CP[] = [
    [390, 425],
    [390, 525],
    [380, 630],
    [340, 735],
    [285, 812],
    [225, 836],
    [168, 812],
    [122, 732],
    [104, 632],
    [110, 548],
    [126, 497],
    [96, 455],
    [64, 372],
    [50, 255],
    [54, 155],
    [78, 107],
    [116, 94],
    [162, 102],
    [212, 146],
    [282, 232],
    [346, 322],
    [378, 380],
  ];
  const cxPx = 406.5;
  const rightPx: CP[] = leftPx.map(([x, y]) => [2 * cxPx - x, y] as CP).reverse();
  const L = samplePoly(bezierShape(leftPx), 220);
  const R = samplePoly(bezierShape(rightPx), 220);
  const bb = bounds([L, R]);
  const M = pxMap(bb.minx, bb.maxx, bb.miny, bb.maxy, W, H);
  const Lm = L.map(M.v);
  const Rm = R.map(M.v);

  const parts = { rim: [], back: [], shelf: [], led: [] } as {
    rim: THREE.BufferGeometry[];
    back: THREE.BufferGeometry[];
    shelf: THREE.BufferGeometry[];
    led: THREE.BufferGeometry[];
  };
  const o = { back: 0.012, shelfT: 0.02, bevel: 0.012, uv: 1.1 };
  // raf yükseklikleri (fotoğraf pikseli)
  wingParts(Lm, D, 0.042, [305, 490, 588, 605, 730].map(M.y), parts, o);
  wingParts(Rm, D, 0.042, [270, 375, 490, 588, 605, 730].map(M.y), parts, o);

  g.add(new THREE.Mesh(merge([...parts.rim, ...parts.shelf]), wood));
  g.add(new THREE.Mesh(merge(parts.back), backWood));
  g.add(new THREE.Mesh(merge(parts.led), led));

  // gövde: kanatların arasında dikey, uçları yuvarlak ince çıta
  const bodyPx: CP[] = [
    [406.5, 397],
    [420, 412],
    [421, 500],
    [415, 620],
    [410, 708],
    [406.5, 726],
    [403, 708],
    [398, 620],
    [392, 500],
    [393, 412],
  ];
  const body = samplePoly(bezierShape(bodyPx), 120).map(M.v);
  g.add(new THREE.Mesh(merge([extrude(new THREE.Shape(body), D - 0.004, -D / 2, 0.01, 1.1)]), wood));
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-23 · Kelebek Raf — 150 × 100 × 22 cm                              */
/* ------------------------------------------------------------------ */

function buildKelebekRaf(tx: TexSet) {
  void tx;
  const W = 1.5,
    H = 1.0,
    D = 0.22;
  const g = new THREE.Group();
  g.name = "VC-23 Kelebek Raf";

  const white = std({ name: "Beyaz lake", color: 0xf3f1ec, roughness: 0.35, metalness: 0 });
  const inner = std({ name: "Sıcak iç yüzey", color: 0xf2e2cc, roughness: 0.6, emissive: 0xffb36a, emissiveIntensity: 0.12 });
  const gold = std({ name: "Altın metal", color: 0xc9a066, roughness: 0.28, metalness: 0.9 });
  const led = ledMat();

  // Sol kanat: üstte dışa-yukarı sivri uçlu yaprak, altta yuvarlak küçük kanat
  const leftPx: CP[] = [
    [405, 470],
    [406, 560],
    [401, 650],
    [386, 722],
    [350, 777],
    [290, 801],
    [225, 801],
    [180, 780],
    [158, 730],
    [157, 668],
    [168, 620],
    [183, 592],
    [150, 573],
    [118, 528],
    [93, 448],
    [66, 362],
    [44, 302],
    [30, 270, true],
    [92, 272],
    [172, 289],
    [252, 322],
    [322, 372],
    [372, 420],
  ];
  const cxPx = 415;
  const rightPx: CP[] = leftPx.map(([x, y, c]) => [2 * cxPx - x, y, c] as CP).reverse();
  const L = samplePoly(bezierShape(leftPx), 220);
  const R = samplePoly(bezierShape(rightPx), 220);
  const bb = bounds([L, R]);
  const M = pxMap(bb.minx, bb.maxx, bb.miny, bb.maxy, W, H);

  const parts = { rim: [], back: [], shelf: [], led: [] } as {
    rim: THREE.BufferGeometry[];
    back: THREE.BufferGeometry[];
    shelf: THREE.BufferGeometry[];
    led: THREE.BufferGeometry[];
  };
  // kanatlar duvardan 18.5 cm çıkar; gövde kapsülü önde 22 cm'ye ulaşır
  const Dw = D - 0.035;
  const o = { back: 0.01, shelfT: 0.018, bevel: 0.012, uv: 1, zBack: -D / 2 };
  wingParts(L.map(M.v), Dw, 0.036, [440, 575, 675, 770].map(M.y), parts, o);
  wingParts(R.map(M.v), Dw, 0.036, [440, 575, 672, 766].map(M.y), parts, o);
  g.add(new THREE.Mesh(merge([...parts.rim, ...parts.shelf]), white));
  g.add(new THREE.Mesh(merge(parts.back), inner));
  g.add(new THREE.Mesh(merge(parts.led), led));

  // gövde: üstü dolgun, aşağı doğru incelen beyaz kapsül (torna profili)
  const top = M.y(462),
    bot = M.y(716);
  const len = top - bot;
  const rMax = 0.042;
  const prof: V2[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40; // 0 alt uç → 1 üst uç
    const r = rMax * Math.sin(Math.PI * Math.pow(t, 0.62)) * (0.55 + 0.45 * t);
    prof.push(v2(Math.max(r, 0.0001), bot + t * len));
  }
  prof[0].x = 0;
  prof[prof.length - 1].x = 0;
  const bodyGeo = new THREE.LatheGeometry(prof, 40);
  bodyGeo.scale(1, 1, 1.15);
  const rTrue = Math.max(...prof.map((q) => q.x));
  const bodyZ = D / 2 - rTrue * 1.15; // kapsülün önü katalog derinliğine değer
  bodyGeo.translate(0, 0, bodyZ);
  const bodyMesh = new THREE.Mesh(bodyGeo, white);
  g.add(bodyMesh);

  // anten: gövdenin tepesinden kıvrılarak yükselen altın çubuk + top uç
  const ant: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const pts = [
      [cxPx + s * 7, 470],
      [cxPx + s * 20, 430],
      [cxPx + s * 45, 370],
      [cxPx + s * 72, 325],
      [cxPx + s * 90, 304],
    ].map(([x, y]) => new THREE.Vector3(M.x(x), M.y(y), bodyZ + 0.01));
    ant.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0055, 8));
    const tip = new THREE.SphereGeometry(0.014, 16, 12);
    tip.scale(1.3, 1, 1);
    tip.translate(pts[4].x + s * 0.008, pts[4].y + 0.002, pts[4].z);
    ant.push(tip);
  }
  g.add(new THREE.Mesh(merge(ant), gold));
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-26 · Balon Raf — 120 × 170 × 25 cm                               */
/* ------------------------------------------------------------------ */

function buildBalonRaf(tx: TexSet) {
  const W = 1.2,
    H = 1.7,
    D = 0.25;
  const g = new THREE.Group();
  g.name = "VC-26 Balon Raf";

  const wood = birch("Ahşap gövde (lake)", tx, 0xfbf1e4);
  wood.roughness = 0.5;
  const backWood = birch("Arka panel ahşap", tx, 0xf3e2cc, 0xffa04a, 0.1);
  const dark = std({ name: "Gölge", color: 0x1c140e, roughness: 0.95 });
  const led = std({ name: "Spot ışık", color: 0xfff0d8, emissive: 0xffc27a, emissiveIntensity: 3, roughness: 0.3 });

  // Balon dış hattı (piksel): üst kubbe, aşağıda daralan boyun, düz taban
  const cx = 285;
  const half: [number, number][] = [
    [390, 22],
    [480, 75],
    [545, 165],
    [566, 280],
    [556, 385],
    [515, 485],
    [455, 575],
    [412, 640],
  ];
  const balloonPx: CP[] = [
    [cx, 8],
    ...half.map(([x, y]) => [x, y] as CP),
    [394, 698, true],
    [2 * cx - 394, 698, true],
    ...half
      .slice()
      .reverse()
      .map(([x, y]) => [2 * cx - x, y] as CP),
  ];
  const balloon = samplePoly(bezierShape(balloonPx), 260);
  const bb = bounds([balloon]);
  const basketBottom = 958;
  const M = pxMap(bb.minx, bb.maxx, bb.miny, basketBottom, W, H);
  const outer = balloon.map(M.v);

  const rim = 0.032;
  const backT = 0.012;
  const inner = offsetInward(outer, rim);
  const woodGeos: THREE.BufferGeometry[] = [];
  const s = new THREE.Shape(outer);
  s.holes.push(new THREE.Path(inner));
  woodGeos.push(extrude(s, D, -D / 2, 0.01, 1.1));
  const backGeo = extrude(new THREE.Shape(offsetInward(outer, rim * 0.5)), backT, -D / 2, 0, 1.1);

  // iki kavisli dikme (meridyen): ortada mercek biçimli sütun
  const innerD = D - backT - 0.01;
  const zIn = -D / 2 + backT;
  const divT = 0.022;
  const divPx: [number, number][] = [
    [274, 12],
    [232, 110],
    [200, 235],
    [189, 350],
    [196, 470],
    [215, 580],
    [247, 700],
  ];
  const divPaths: V2[][] = [];
  for (const sgn of [-1, 1]) {
    const path = new THREE.SplineCurve(divPx.map(([x, y]) => M.v(v2(sgn < 0 ? x : 2 * cx - x, y)))).getSpacedPoints(80);
    divPaths.push(path);
    const l: V2[] = [],
      r: V2[] = [];
    path.forEach((p, i) => {
      const a = path[Math.max(0, i - 1)],
        b = path[Math.min(path.length - 1, i + 1)];
      const t = b.clone().sub(a).normalize();
      const nn = v2(-t.y, t.x).multiplyScalar(divT / 2);
      l.push(p.clone().add(nn));
      r.push(p.clone().sub(nn));
    });
    woodGeos.push(extrude(new THREE.Shape([...l, ...r.reverse()]), innerD, zIn, 0.004, 1.1));
  }
  const divX = (path: V2[], y: number) => {
    let best = path[0];
    for (const p of path) if (Math.abs(p.y - y) < Math.abs(best.y - y)) best = p;
    return best.x;
  };

  // raflar: en üstte yalnız yan sütunlarda, diğerleri boydan boya
  const shelfT = 0.02;
  const sd = innerD - 0.005;
  const sz = zIn + sd / 2;
  const lights: THREE.BufferGeometry[] = [];
  const shelfPx = [150, 295, 420, 575];
  shelfPx.forEach((py, i) => {
    const y = M.y(py);
    const a = scan(inner, y + shelfT / 2)[0];
    const b = scan(inner, y - shelfT / 2)[0];
    const x0 = Math.min(a[0], b[0]) - 0.004;
    const x1 = Math.max(a[1], b[1]) + 0.004;
    const dl = divX(divPaths[0], y),
      dr = divX(divPaths[1], y);
    if (i === 0) {
      woodGeos.push(boxGeo(dl - x0, shelfT, sd, [(x0 + dl) / 2, y, sz], 0.9, 0.2));
      woodGeos.push(boxGeo(x1 - dr, shelfT, sd, [(x1 + dr) / 2, y, sz], 0.9, 0.6));
    } else {
      woodGeos.push(boxGeo(x1 - x0, shelfT, sd, [(x0 + x1) / 2, y, sz], 0.9, i * 0.37));
    }
    // raf altı spotlar: her sütunun ortasında
    const xin0 = Math.max(a[0], b[0]),
      xin1 = Math.min(a[1], b[1]);
    const cols = i === 0 ? [(xin0 + dl) / 2, (dr + xin1) / 2] : [(xin0 + dl) / 2, (dl + dr) / 2, (dr + xin1) / 2];
    for (const lx of cols) {
      const c = new THREE.CylinderGeometry(0.018, 0.018, 0.005, 20);
      c.translate(lx, y - shelfT / 2 - 0.0025, sz + 0.03);
      lights.push(c);
    }
  });
  // orta sütun tepesinde küçük lamba
  {
    const c = new THREE.CylinderGeometry(0.02, 0.02, 0.006, 20);
    c.translate(0, M.y(36), sz + 0.03);
    lights.push(c);
  }

  // balonu sepete bağlayan iki kavisli şerit
  const strutT = 0.024;
  for (const sgn of [-1, 1]) {
    const pts = [
      [196, 690],
      [199, 740],
      [207, 785],
      [214, 815],
    ].map(([x, y]) => M.v(v2(sgn < 0 ? x : 2 * cx - x, y)));
    const path = new THREE.SplineCurve(pts).getSpacedPoints(30);
    const l: V2[] = [],
      r: V2[] = [];
    path.forEach((p, i) => {
      const a = path[Math.max(0, i - 1)],
        b = path[Math.min(path.length - 1, i + 1)];
      const t = b.clone().sub(a).normalize();
      const nn = v2(-t.y, t.x).multiplyScalar(strutT / 2);
      l.push(p.clone().add(nn));
      r.push(p.clone().sub(nn));
    });
    woodGeos.push(extrude(new THREE.Shape([...l, ...r.reverse()]), D - 0.06, -D / 2 + 0.03, 0.006, 1.1));
  }

  // sepet: üstü açık kutu + kulp oyuklu çekmece
  const bx0 = M.x(175),
    bx1 = M.x(395);
  const bw = bx1 - bx0;
  const bTop = M.y(808);
  const bMid = M.y(860);
  const bd = D - 0.02;
  const bz = -D / 2 + bd / 2;
  const wt = 0.018;
  woodGeos.push(boxGeo(bw, bMid, bd - 0.022, [0, bMid / 2, bz - 0.011], 0.8, 0.1)); // gövde
  woodGeos.push(boxGeo(bw, wt, bd, [0, bMid - wt / 2, bz], 0.8, 0.4)); // iç taban / çekmece üstü
  woodGeos.push(boxGeo(bw, bTop - bMid, wt, [0, (bTop + bMid) / 2, bz + bd / 2 - wt / 2], 0.8, 0.5)); // ön pervaz
  woodGeos.push(boxGeo(bw, bTop - bMid, wt, [0, (bTop + bMid) / 2, bz - bd / 2 + wt / 2], 0.8, 0.7)); // arka
  for (const sx of [-1, 1]) {
    woodGeos.push(boxGeo(wt, bTop - bMid, bd, [sx * (bw / 2 - wt / 2), (bTop + bMid) / 2, bz], 0.8, 0.9));
    woodGeos.push(boxGeo(wt, bMid, bd, [sx * (bw / 2 - wt / 2), bMid / 2, bz], 0.8, 0.3));
  }
  woodGeos.push(boxGeo(bw, 0.016, bd, [0, 0.008, bz], 0.8, 0.2)); // alt

  // çekmece ön paneli: üstü düz, altı yuvarlak kulp boşluğu (Shape deliği)
  const fw = bw - 2 * wt - 0.008;
  const fh = bMid - wt - 0.016 - 0.008;
  const fy0 = 0.016 + 0.004;
  const front = new THREE.Shape();
  front.moveTo(-fw / 2, fy0);
  front.lineTo(fw / 2, fy0);
  front.lineTo(fw / 2, fy0 + fh);
  front.lineTo(-fw / 2, fy0 + fh);
  front.lineTo(-fw / 2, fy0);
  const hy = fy0 + fh - 0.022; // kulp boşluğunun düz üst kenarı
  const hw = (M.x(323) - M.x(247)) / 2;
  const hh = 0.05;
  const hole = new THREE.Path();
  hole.moveTo(-hw, hy);
  hole.lineTo(hw, hy);
  hole.bezierCurveTo(hw, hy - hh * 1.2, -hw, hy - hh * 1.2, -hw, hy);
  front.holes.push(hole);
  woodGeos.push(extrude(front, 0.02, bz + bd / 2 - 0.02, 0.003, 1.1));
  g.add(box(hw * 2 + 0.01, hh + 0.01, 0.002, dark, [0, hy - hh / 2, bz + bd / 2 - 0.021]));

  g.add(new THREE.Mesh(merge(woodGeos), wood));
  g.add(new THREE.Mesh(merge([backGeo]), backWood));
  g.add(new THREE.Mesh(merge(lights, false), led));
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-10 · Orbis Sehpa — 50 × 52 × 50 cm                                */
/* ------------------------------------------------------------------ */

/**
 * Ahşap küre / yarım küre: kutup ekseni öne (+Z) bakar, ceviz dokusunun
 * yatay damarları enlem çizgilerine oturur → önde iç içe halkalar (alın damarı).
 */
function woodSphere(r: number, kind: "full" | "domeUp" | "domeDown", meters = 0.42) {
  const half = kind !== "full";
  const geo = new THREE.SphereGeometry(r, 64, 40, 0, half ? Math.PI : Math.PI * 2);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const k = half ? 1 : 2; // çevre boyunca doku tekrar sayısı (dikişsiz)
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const theta = (1 - uv.getY(i)) * Math.PI; // +Y kutbundan açı
    uv.setXY(i, u * k, (theta * r) / meters);
  }
  if (kind === "full") geo.rotateX(Math.PI / 2);
  else if (kind === "domeUp") geo.rotateX(-Math.PI / 2);
  else geo.rotateX(Math.PI / 2);
  return geo;
}

function buildOrbisSehpa(tx: TexSet) {
  const g = new THREE.Group();
  g.name = "VC-10 Orbis Sehpa";
  const walnut = pbr("Koyu ceviz", tx, "walnut", { roughness: 0.7, normalScale: 0.6, color: 0xa2c4f0 });

  // ölçüler: alt yarım küre → küre (sola kaçık) → üst yarım küre → tabla
  const R1 = 0.135; // alt kubbe
  const r2 = 0.125; // orta küre
  const R3 = 0.13; // üst kubbe (ters)
  const x1 = 0.012,
    x2 = -0.07,
    x3 = 0.016;
  const y2 = Math.sqrt((R1 + r2) ** 2 - (x2 - x1) ** 2) - 0.002;
  const y3 = y2 + Math.sqrt((r2 + R3) ** 2 - (x3 - x2) ** 2) - 0.002;
  const topT = 0.52 - y3;

  const bottom = woodSphere(R1, "domeUp");
  bottom.rotateY(0.3);
  bottom.translate(x1, 0, 0);
  const mid = woodSphere(r2, "full");
  mid.rotateY(-0.35);
  mid.rotateX(0.15);
  mid.translate(x2, y2, 0.005);
  const upper = woodSphere(R3, "domeDown");
  upper.rotateY(0.2);
  upper.translate(x3, y3, 0);
  g.add(new THREE.Mesh(merge([bottom, mid, upper], false), walnut));

  // yuvarlak tabla Ø50 cm, kenarı hafif yuvarlatılmış
  const R = 0.25;
  const e = 0.008; // kenar yuvarlatma yarıçapı
  // profil: alt orta → yuvarlatılmış dış kenar → üst orta
  const prof: V2[] = [v2(0.0001, 0)];
  for (let i = 0; i <= 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2);
    prof.push(v2(R - e + e * Math.cos(a), e + e * Math.sin(a)));
  }
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    prof.push(v2(R - e + e * Math.cos(a), topT - e + e * Math.sin(a)));
  }
  prof.push(v2(0.0001, topT));
  const disc = new THREE.LatheGeometry(prof, 96);
  disc.computeVertexNormals();
  projectUV(disc, { meters: 0.55, ou: 0.3, ov: 0.1 });
  disc.translate(0, y3, 0);
  g.add(new THREE.Mesh(disc, walnut));
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-20 · Tropikal Desenli Puf — Ø40 × 45 cm                          */
/* ------------------------------------------------------------------ */

/** Krem zemin üzerinde tropikal yapraklar, tukanlar, kakadular, papağanlar. */
function tropicalTexture() {
  const t = canvasTexture(1024, 512, (ctx, w, h) => {
    const r = rng(20);
    const R = (a: number, b: number) => a + r() * (b - a);
    const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];

    // zemin: krem keten
    ctx.fillStyle = "#efe7d2";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = r() < 0.5 ? "rgba(255,255,255,0.18)" : "rgba(150,130,90,0.08)";
      ctx.fillRect(R(0, w), R(0, h), R(1, 3), 1);
    }

    // yatay dikişsiz tekrar için her öğe x-w, x, x+w konumlarında çizilir
    const wrap = (x: number, draw: () => void) => {
      for (const dx of [-w, 0, w]) {
        if (x + dx < -260 || x + dx > w + 260) continue;
        ctx.save();
        ctx.translate(dx, 0);
        draw();
        ctx.restore();
      }
    };

    const greens = ["#a9b832", "#c4c43c", "#7f9a2c", "#5e7f2a", "#3f6526", "#2a4a22", "#d6c54a"];

    // ince yaprak (mızrak biçimli)
    const leaflet = (x: number, y: number, ang: number, len: number, wid: number, col: string) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.45, -wid, len, 0);
      ctx.quadraticCurveTo(len * 0.45, wid, 0, 0);
      ctx.fill();
      ctx.strokeStyle = "rgba(40,50,15,0.35)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len * 0.9, 0);
      ctx.stroke();
      ctx.restore();
    };

    // palmiye yaprağı: kavisli orta damar + iki yanda yaprakçıklar
    const frond = (x: number, y: number, ang: number, len: number) => {
      const c1 = pick(greens),
        c2 = pick(greens);
      const bend = R(-0.5, 0.5);
      const n = Math.floor(len / 7);
      ctx.strokeStyle = "#6c6a26";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const a = ang + bend * t;
        const px = x + Math.cos(ang + (bend * t) / 2) * len * t;
        const py = y + Math.sin(ang + (bend * t) / 2) * len * t;
        ctx.lineTo(px, py);
        if (i > 1 && i < n) {
          const l = len * 0.34 * Math.sin(Math.PI * (0.25 + 0.75 * t)) + 6;
          leaflet(px, py, a - 1.0 - 0.3 * t, l, l * 0.13, i % 2 ? c1 : c2);
          leaflet(px, py, a + 1.0 + 0.3 * t, l, l * 0.13, i % 2 ? c2 : c1);
        }
      }
      ctx.stroke();
    };

    // monstera: yürek biçimli, yarıklı geniş yaprak
    const monstera = (x: number, y: number, ang: number, s: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      const col = pick(["#4f7d2a", "#3c6a26", "#6f9530", "#2f5622"]);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(s * 0.2, -s * 0.75, s * 1.0, -s * 0.7, s * 1.25, 0);
      ctx.bezierCurveTo(s * 1.0, s * 0.7, s * 0.2, s * 0.75, 0, 0);
      ctx.fill();
      // yarıklar
      ctx.strokeStyle = "#efe7d2";
      ctx.lineCap = "round";
      for (let i = 1; i <= 5; i++) {
        const t = i / 6.2;
        for (const sd of [-1, 1]) {
          ctx.lineWidth = s * 0.035;
          ctx.beginPath();
          ctx.moveTo(s * (t + 0.08), sd * s * 0.62 * Math.sin(Math.PI * (t * 0.9 + 0.05)));
          ctx.lineTo(s * (t + 0.02), sd * s * 0.2 * Math.sin(Math.PI * t));
          ctx.stroke();
        }
      }
      ctx.strokeStyle = "#c9cf6a";
      ctx.lineWidth = s * 0.03;
      ctx.beginPath();
      ctx.moveTo(-s * 0.2, 0);
      ctx.lineTo(s * 1.15, 0);
      ctx.stroke();
      ctx.restore();
    };

    // yelpaze palmiye: tek noktadan ışınsal dar yapraklar
    const fan = (x: number, y: number, ang: number, s: number) => {
      const cols = ["#d8b23a", "#c9c43e", "#9fb436", "#e0a832"];
      for (let i = 0; i < 16; i++) {
        const a = ang - 1.1 + (2.2 * i) / 15 + R(-0.05, 0.05);
        leaflet(x, y, a, s * R(0.8, 1.05), s * 0.07, pick(cols));
      }
    };

    // küçük yıldız yapraklar
    const star = (x: number, y: number, s: number) => {
      const col = pick(["#b8c13a", "#8fa832", "#d3c64a"]);
      for (let i = 0; i < 9; i++) leaflet(x, y, (i / 9) * Math.PI * 2, s, s * 0.18, col);
    };

    // gövdeler (dikey ince saplar)
    for (let i = 0; i < 7; i++) {
      const x = R(0, w);
      wrap(x, () => {
        ctx.strokeStyle = pick(["#a08a3a", "#8a7a34", "#b39a48"]);
        ctx.lineWidth = R(3, 6);
        ctx.beginPath();
        ctx.moveTo(x, h + 10);
        ctx.bezierCurveTo(x + R(-20, 20), h * 0.6, x + R(-25, 25), h * 0.3, x + R(-15, 15), -10);
        ctx.stroke();
      });
    }

    const items: [number, () => void][] = [];
    for (let i = 0; i < 16; i++) {
      const x = R(0, w),
        y = R(20, h - 20),
        a = R(0, Math.PI * 2),
        s = R(70, 105);
      items.push([x, () => monstera(x, y, a, s)]);
    }
    for (let i = 0; i < 12; i++) {
      const x = R(0, w),
        y = R(40, h + 30),
        a = R(-2.4, -0.7),
        s = R(100, 150);
      items.push([x, () => fan(x, y, a, s)]);
    }
    for (let i = 0; i < 70; i++) {
      const x = R(0, w),
        y = R(0, h),
        a = R(-Math.PI, Math.PI),
        l = R(120, 220);
      items.push([x, () => frond(x, y, a, l)]);
    }
    for (let i = 0; i < 26; i++) {
      const x = R(0, w),
        y = R(0, h),
        s = R(12, 22);
      items.push([x, () => star(x, y, s)]);
    }
    // karıştırarak çiz (katmanlı görünüm)
    items.sort(() => r() - 0.5);
    for (const [x, d] of items) wrap(x, d);

    // --- kuşlar ---
    const toucan = (x: number, y: number, s: number, flip: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(flip * s, s);
      // dal
      ctx.strokeStyle = "#7a5a2a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-40, 48);
      ctx.lineTo(50, 40);
      ctx.stroke();
      // kuyruk
      ctx.fillStyle = "#151515";
      ctx.beginPath();
      ctx.moveTo(10, 30);
      ctx.lineTo(48, 92);
      ctx.lineTo(36, 96);
      ctx.lineTo(0, 38);
      ctx.fill();
      // gövde
      ctx.beginPath();
      ctx.ellipse(8, 14, 16, 30, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2d5f6a";
      ctx.beginPath();
      ctx.ellipse(14, 18, 8, 20, -0.5, 0, Math.PI * 2);
      ctx.fill();
      // baş ve beyaz-sarı gerdan
      ctx.fillStyle = "#151515";
      ctx.beginPath();
      ctx.arc(-6, -16, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f4ecc8";
      ctx.beginPath();
      ctx.ellipse(-12, -6, 8, 10, 0.3, 0, Math.PI * 2);
      ctx.fill();
      // gaga
      const gr = ctx.createLinearGradient(-60, -20, -14, -16);
      gr.addColorStop(0, "#e8a020");
      gr.addColorStop(0.6, "#f2c83a");
      gr.addColorStop(1, "#e57a1c");
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(-14, -24);
      ctx.quadraticCurveTo(-48, -30, -64, -10);
      ctx.quadraticCurveTo(-40, -12, -14, -10);
      ctx.fill();
      ctx.strokeStyle = "#151515";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-60, -11);
      ctx.lineTo(-62, -9);
      ctx.stroke();
      // göz
      ctx.fillStyle = "#3fa0c8";
      ctx.beginPath();
      ctx.arc(-6, -18, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.arc(-6, -18, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const cockatoo = (x: number, y: number, s: number, flip: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(flip * s, s);
      ctx.strokeStyle = "#7a5a2a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-30, 60);
      ctx.lineTo(40, 56);
      ctx.stroke();
      // kuyruk
      ctx.fillStyle = "#ddd8c8";
      ctx.beginPath();
      ctx.moveTo(-4, 50);
      ctx.lineTo(-14, 110);
      ctx.lineTo(4, 108);
      ctx.lineTo(10, 50);
      ctx.fill();
      // gövde
      const gb = ctx.createLinearGradient(-20, -10, 20, 60);
      gb.addColorStop(0, "#fbf9f2");
      gb.addColorStop(1, "#cfcabb");
      ctx.fillStyle = gb;
      ctx.beginPath();
      ctx.ellipse(2, 22, 18, 36, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(120,115,100,0.5)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(8, 10 + i * 9, 12, 0.2, 1.4);
        ctx.stroke();
      }
      // tepelik (turuncu-sarı)
      for (let i = 0; i < 9; i++) {
        const a = -2.6 + i * 0.16;
        leaflet(-2, -22, a, 30 - Math.abs(i - 4) * 2, 5, i % 2 ? "#f0a030" : "#f5c843");
      }
      // baş
      ctx.fillStyle = "#faf7ef";
      ctx.beginPath();
      ctx.arc(-4, -18, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#222";
      ctx.beginPath();
      ctx.moveTo(-14, -18);
      ctx.quadraticCurveTo(-26, -16, -20, -6);
      ctx.lineTo(-12, -10);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-7, -21, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const parrot = (x: number, y: number, s: number, flip: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(flip * s, s);
      ctx.fillStyle = "#1d3c44";
      ctx.beginPath();
      ctx.moveTo(4, 30);
      ctx.lineTo(-10, 120);
      ctx.lineTo(2, 118);
      ctx.lineTo(14, 32);
      ctx.fill();
      ctx.fillStyle = "#2f7d86";
      ctx.beginPath();
      ctx.ellipse(6, 14, 14, 30, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#163038";
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 3; j++) {
          ctx.beginPath();
          ctx.arc(j * 7, i * 7 + j * 2, 4, 0.3, Math.PI - 0.3);
          ctx.stroke();
        }
      ctx.fillStyle = "#24343a";
      ctx.beginPath();
      ctx.arc(0, -16, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e8d8a0";
      ctx.beginPath();
      ctx.moveTo(-8, -18);
      ctx.quadraticCurveTo(-20, -16, -14, -8);
      ctx.lineTo(-6, -12);
      ctx.fill();
      ctx.restore();
    };

    const birds: [number, () => void][] = [
      [170, () => toucan(170, 330, 1.55, 1)],
      [700, () => toucan(700, 75, 1.45, 1)],
      [430, () => cockatoo(430, 230, 1.5, -1)],
      [910, () => cockatoo(910, 270, 1.4, -1)],
      [70, () => parrot(70, 70, 1.4, -1)],
      [600, () => parrot(600, 300, 1.3, -1)],
    ];
    for (const [x, d] of birds) wrap(x, d);
  });
  t.userData.mimeType = "image/jpeg";
  return t;
}

function buildTropikalPuf(tx: TexSet) {
  const g = new THREE.Group();
  g.name = "VC-20 Tropikal Desenli Puf";

  const fabric = std({
    name: "Tropikal desenli kumaş",
    map: tropicalTexture(),
    normalMap: imgTex(tx.fabric_nor, false),
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.92,
    metalness: 0,
  });
  const velvet = std({
    name: "Kırmızı kadife",
    color: 0xa8130f,
    normalMap: imgTex(tx.fabric_nor, false),
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.82,
    metalness: 0,
  });
  const lacquer = std({ name: "Kırmızı lake", color: 0xa80f0b, roughness: 0.14, metalness: 0 });

  const Rb = 0.193; // gövde yarıçapı
  const footR = 0.043;
  const y0 = 0.062; // gövde altı
  const yTop = 0.425; // kumaş üst kenarı (biye)

  // gövde: hafif dolgun silindir, alt kenar yuvarlak
  const prof: V2[] = [];
  const nb = 6;
  for (let i = 0; i <= nb; i++) {
    const a = -Math.PI / 2 + (i / nb) * (Math.PI / 2);
    prof.push(v2(Rb - 0.012 + 0.012 * Math.cos(a), y0 + 0.012 + 0.012 * Math.sin(a)));
  }
  prof.unshift(v2(0.0001, y0));
  for (let i = 1; i <= 24; i++) {
    const t = i / 24;
    const y = y0 + 0.012 + t * (yTop - y0 - 0.012);
    prof.push(v2(Rb + 0.003 * Math.sin(Math.PI * t), y));
  }
  const body = new THREE.LatheGeometry(prof, 96);
  // UV: çevrede 2 karo; dikeyde gerçek yüksekliğe göre (karo yüksekliği 0.37 m)
  {
    const pos = body.attributes.position as THREE.BufferAttribute;
    const uv = body.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 2, (pos.getY(i) - y0) / (yTop - y0));
    }
  }
  g.add(new THREE.Mesh(body, fabric));

  // kırmızı kadife oturak: gövdeden hafif taşan bant + yuvarlak kenar + bombeli üst
  const cp: V2[] = [v2(Rb - 0.004, yTop - 0.006), v2(Rb + 0.002, yTop - 0.001), v2(Rb + 0.003, yTop + 0.006)];
  const re = 0.009;
  const yEdge = 0.441 - re;
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    cp.push(v2(Rb + 0.003 - re + re * Math.cos(a), yEdge + re * Math.sin(a)));
  }
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    cp.push(v2((Rb + 0.003 - re) * (1 - t), 0.441 + 0.009 * Math.sin((Math.PI / 2) * Math.min(1, t * 1.6))));
  }
  cp[cp.length - 1].x = 0.0001;
  const seat = new THREE.LatheGeometry(cp, 96);
  g.add(new THREE.Mesh(seat, velvet));

  // biye: oturağın üst kenarını saran kırmızı fitil
  const pip = new THREE.TorusGeometry(Rb, 0.005, 10, 120);
  pip.rotateX(Math.PI / 2);
  pip.translate(0, yEdge + 0.004, 0);
  g.add(new THREE.Mesh(pip, velvet));

  // küre ayaklar: 4 adet, biri öne bakar (önden üç tanesi görünür)
  const feet: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const s = new THREE.SphereGeometry(footR, 32, 20);
    s.translate(Math.sin(a) * 0.145, footR, Math.cos(a) * 0.145);
    feet.push(s);
  }
  g.add(new THREE.Mesh(merge(feet, false), lacquer));
  return g;
}

export const builders: Record<string, (tx: TexSet) => THREE.Group> = {
  "kelebek-kitaplik": buildKelebekKitaplik,
  "kelebek-raf": buildKelebekRaf,
  "balon-raf": buildBalonRaf,
  "orbis-sehpa": buildOrbisSehpa,
  "tropikal-desenli-puf": buildTropikalPuf,
};
