/**
 * Aynalar — heykelsi ahşap çerçeveli zemin / duvar aynaları (VC-37 … VC-42).
 *
 * Tüm çerçeveler fotoğraflardan çıkarılmış kontur noktalarıyla (piksel →
 * metre) kurulur; THREE.Shape + ExtrudeGeometry (pahlı) ile oyulmuş görünüm
 * verilir. Duvar tarafı (arka) her zaman düzdür. Her modelin sonunda `fit`
 * ile katalog ölçüsüne (G × Y × D) tam oturtulur: y = 0 alt kenar, arka yüz
 * z = -D/2, ön yüz +Z.
 */
import { THREE, box, pbr, projectUV, rng, std, mergeGeometries, type TexSet } from "../kit";
import { mergeVertices, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type V2 = THREE.Vector2;
const v2 = (x: number, y: number) => new THREE.Vector2(x, y);

/* ------------------------------------------------------------------ */
/* Ortak yardımcılar                                                   */
/* ------------------------------------------------------------------ */

/** Fotoğraf pikselleri → metre (y yukarı). */
function px(pts: number[][], s: number, cx: number, cy: number): V2[] {
  return pts.map(([x, y]) => v2((x - cx) * s, (cy - y) * s));
}

function area(p: V2[]) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i].x * q.y - q.x * p[i].y;
  }
  return a / 2;
}

/** Saat yönünün tersine (CCW) çevirir. */
function ccw(p: V2[]) {
  return area(p) < 0 ? p.slice().reverse() : p;
}

/** Kapalı, yumuşak eğri (centripetal Catmull-Rom) → n eşit aralıklı nokta. */
function smooth(pts: V2[], n: number): V2[] {
  const c = new THREE.CatmullRomCurve3(
    pts.map((p) => new THREE.Vector3(p.x, p.y, 0)),
    true,
    "centripetal",
  );
  return ccw(c.getSpacedPoints(n).slice(0, n).map((p) => v2(p.x, p.y)));
}

/** Kapalı kırık çizgi (köşeli) → n eşit aralıklı nokta. */
function resampleLinear(pts: V2[], n: number): V2[] {
  const p = ccw(pts);
  const seg: number[] = [];
  let L = 0;
  for (let i = 0; i < p.length; i++) {
    const d = p[i].distanceTo(p[(i + 1) % p.length]);
    seg.push(d);
    L += d;
  }
  const out: V2[] = [];
  let k = 0,
    acc = 0;
  for (let j = 0; j < n; j++) {
    const t = (j / n) * L;
    while (acc + seg[k] < t) acc += seg[k++];
    const f = (t - acc) / seg[k];
    out.push(p[k].clone().lerp(p[(k + 1) % p.length], f));
  }
  return out;
}

/** CCW kapalı eğriyi dışa doğru d(p) kadar öteler (negatif → içe). */
function offset(p: V2[], d: number | ((q: V2) => number)): V2[] {
  const n = p.length;
  return p.map((q, i) => {
    const a = p[(i - 1 + n) % n];
    const b = p[(i + 1) % n];
    const t = b.clone().sub(a).normalize();
    const nrm = v2(t.y, -t.x);
    return q.clone().addScaledVector(nrm, typeof d === "number" ? d : d(q));
  });
}

function shapeOf(outer: V2[], holes: V2[][] = []) {
  const s = new THREE.Shape(outer);
  for (const h of holes) s.holes.push(new THREE.Path(h));
  return s;
}

/**
 * Pahlı ekstrüzyon; arka pah ezilerek duvara oturan düz arka yüz elde edilir.
 * Sonuç z ∈ [z0, z0 + depth + bevel].
 */
function extrudeFlat(
  shape: THREE.Shape,
  depth: number,
  bevel: number,
  o: { size?: number; segs?: number; curve?: number; z0?: number } = {},
) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: o.size ?? bevel,
    bevelSegments: o.segs ?? 4,
    curveSegments: o.curve ?? 12,
  });
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getZ(i) < 0) {
      pos.setZ(i, 0);
      nor.setXYZ(i, 0, 0, -1);
    }
  }
  if (o.z0) g.translate(0, 0, o.z0);
  return g;
}

/** Ahşap UV'si: dikey damar (doku damarı u yönünde). */
function woodUV(g: THREE.BufferGeometry, meters = 0.85, rotate = true) {
  projectUV(g, { meters, rotate });
  return g;
}

/**
 * Grubu katalog ölçüsüne oturtur: dönüşümler geometriye işlenir, X'te
 * ortalanır, y = 0 alt kenar, arka yüz z = -D/2.
 */
function fit(g: THREE.Group, W: number, H: number, D: number) {
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g, true);
  const sz = bb.getSize(new THREE.Vector3());
  const M = new THREE.Matrix4()
    .makeTranslation(0, 0, -D / 2)
    .multiply(new THREE.Matrix4().makeScale(W / sz.x, H / sz.y, D / sz.z))
    .multiply(new THREE.Matrix4().makeTranslation(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -bb.min.z));
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.applyMatrix4(M.clone().multiply(m.matrixWorld));
    m.position.set(0, 0, 0);
    m.rotation.set(0, 0, 0);
    m.scale.set(1, 1, 1);
  });
  g.updateMatrixWorld(true);
  return g;
}

function mats(tx: TexSet) {
  return {
    wood: pbr("Ceviz masif", tx, "walnut", { roughness: 0.55, normalScale: 0.8 }),
    mirror: std({ name: "Ayna", color: 0xdfe3e6, metalness: 1, roughness: 0.05 }),
    dark: std({ name: "Ayna kenarı", color: 0x15110e, roughness: 0.6 }),
  };
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material) {
  return new THREE.Mesh(geo, mat);
}

/** Yumuşak (kırışık açılı) normaller + indeksleme → daha küçük GLB. */
function finish(geo: THREE.BufferGeometry, creaseDeg = 55) {
  return mergeVertices(toCreasedNormals(geo, THREE.MathUtils.degToRad(creaseDeg)), 1e-5);
}

/** Yaprak (mercek) kesiti: (0,0) → (L,0), hafif kavisli. */
function leafShape(L: number, w: number, bend = 0, n = 10) {
  const top: V2[] = [];
  const bot: V2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const cy = bend * Math.sin(Math.PI * t) * L;
    const hw = (w / 2) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), 0.75) * (1 - 0.25 * t);
    top.push(v2(t * L, cy + hw));
    bot.push(v2(t * L, cy - hw));
  }
  return new THREE.Shape([...bot, ...top.reverse().slice(1, -1)]);
}

/* ------------------------------------------------------------------ */
/* VC-37 · Silver Ahşap Ayna — 85 × 180 × 6 cm                          */
/* ------------------------------------------------------------------ */

export function buildSilver(tx: TexSet) {
  const g = new THREE.Group();
  g.name = "VC-37 Silver Ahşap Ayna";
  const { wood, mirror } = mats(tx);
  const S = 0.002,
    CX = 357,
    CY = 995;

  // dış kontur: sol üstte yüksek tepe, sağda omuz, ortada bel
  const outer = smooth(
    px(
      [
        [150, 290], [168, 160], [232, 98], [298, 90], [350, 140], [400, 205], [455, 245], [520, 258],
        [560, 318], [566, 420], [535, 500], [496, 565], [494, 690], [500, 800], [474, 900], [428, 962],
        [350, 990], [268, 984], [208, 925], [162, 810], [146, 700], [158, 560], [150, 420],
      ],
      S, CX, CY,
    ),
    150,
  );
  // ayna (iç) konturu
  const inner0 = smooth(
    px(
      [
        [246, 400], [262, 330], [318, 303], [392, 318], [442, 356], [466, 392], [450, 452], [430, 525],
        [436, 620], [440, 700], [420, 772], [380, 820], [320, 836], [270, 810], [246, 740], [240, 650],
        [250, 550], [245, 470],
      ],
      S, CX, CY,
    ),
    120,
  );
  const inner = offset(inner0, 0.018);
  // merkezden yön → sağ üstte kalın, aşağıda ince iç sırt (fotoğraftaki kıvrılan dudak)
  const c = v2(0.0, 0.85);
  const lipW = (q: V2) => {
    const d = q.clone().sub(c).normalize();
    return 0.035 + 0.045 * Math.max(0, d.x * 0.55 + d.y * 0.85);
  };

  // gövde: geniş, yuvarlatılmış ana çerçeve
  const base = extrudeFlat(shapeOf(outer, [offset(inner, 0.05)]), 0.02, 0.022, { size: 0.03, segs: 4 });
  // iç sırt: aynanın çevresinde kabaran ikinci katman
  const lip = extrudeFlat(shapeOf(offset(inner, lipW), [offset(inner, 0.004)]), 0.036, 0.02, {
    size: 0.009,
    segs: 4,
  });
  const frame = finish(mergeGeometries([woodUV(base), woodUV(lip, 0.85)])!);
  g.add(mesh(frame, wood));

  // ayna camı (çerçevenin altına taşar)
  g.add(mesh(extrudeFlat(shapeOf(offset(inner, 0.02)), 0.004, 0, { z0: 0.012 }), mirror));
  return fit(g, 0.85, 1.8, 0.06);
}

/* ------------------------------------------------------------------ */
/* VC-38 · Kanyon Ahşap Ayna — 110 × 190 × 8 cm                        */
/* ------------------------------------------------------------------ */

/** Dış ve iç kontur arasında köşeli (fasetli) oyma yüzey + yan duvarlar. */
function facetRing(outer: V2[], inner: V2[], K: number, seed: number) {
  const r = rng(seed);
  const n = outer.length;
  // iç eğriyi dış eğriyle hizala (başlangıç açısı)
  const ang = (p: V2) => Math.atan2(p.y - 0.95, p.x);
  const a0 = ang(outer[0]);
  let best = 0,
    bd = 9;
  inner.forEach((p, i) => {
    const d = Math.abs(Math.atan2(Math.sin(ang(p) - a0), Math.cos(ang(p) - a0)));
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  const inn = inner.map((_, i) => inner[(i + best) % n]);

  const zEdge = 0.022,
    zIn = 0.03;
  // ızgara: satır k = 0 (dış) … K (iç)
  const grid: THREE.Vector3[][] = [];
  for (let k = 0; k <= K; k++) {
    const row: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const t = k / K;
      const p = outer[i].clone().lerp(inn[i], t);
      let z = k === 0 ? zEdge : k === K ? zIn : 0.05 + r() * 0.04;
      if (k > 0 && k < K) {
        const w = outer[i].distanceTo(inn[i]);
        p.add(v2((r() - 0.5) * w * 0.1, (r() - 0.5) * w * 0.1));
        if ((i + k) % 2 === 1) z *= 0.45; // derin oyuklar ↔ keskin sırtlar
      }
      row.push(new THREE.Vector3(p.x, p.y, z));
    }
    grid.push(row);
  }
  const pos: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, dir?: THREE.Vector3) => {
    const nrm = b.clone().sub(a).cross(c.clone().sub(a));
    const ref = dir ?? new THREE.Vector3(0, 0, 1);
    if (nrm.dot(ref) < 0) [b, c] = [c, b];
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };
  for (let k = 0; k < K; k++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = grid[k][i],
        b = grid[k][j],
        c = grid[k + 1][j],
        d = grid[k + 1][i];
      if (r() < 0.5) {
        tri(a, b, c);
        tri(a, c, d);
      } else {
        tri(a, b, d);
        tri(b, c, d);
      }
    }
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));

  // dış duvar + düz arka yüz
  const wall = (pts: THREE.Vector3[], z0: number, outward: boolean) => {
    const out: number[] = [];
    const cx = new THREE.Vector3(0, 0.95, 0);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i],
        q = pts[(i + 1) % pts.length];
      const a = new THREE.Vector3(p.x, p.y, z0),
        b = new THREE.Vector3(q.x, q.y, z0);
      const dir = p.clone().setZ(0).sub(cx).multiplyScalar(outward ? 1 : -1);
      const t0 = [a, b, q] as THREE.Vector3[];
      const t1 = [a, q, p] as THREE.Vector3[];
      for (const [x, y, z] of [t0, t1]) {
        let yy = y,
          zz = z;
        const nn = y.clone().sub(x).cross(z.clone().sub(x));
        if (nn.dot(dir) < 0) [yy, zz] = [zz, yy];
        out.push(x.x, x.y, x.z, yy.x, yy.y, yy.z, zz.x, zz.y, zz.z);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
    return geo;
  };
  const outerWall = wall(grid[0], 0, true);
  // düz arka yüz: üçgen sarımı ters çevrilerek −Z'ye baktırılır
  const backFix = new THREE.ShapeGeometry(shapeOf(outer, [inn])).toNonIndexed();
  backFix.deleteAttribute("uv");
  backFix.deleteAttribute("normal");
  {
    const bp = backFix.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i += 3) {
      const x = bp.getX(i + 1), y = bp.getY(i + 1), z = bp.getZ(i + 1);
      bp.setXYZ(i + 1, bp.getX(i + 2), bp.getY(i + 2), bp.getZ(i + 2));
      bp.setXYZ(i + 2, x, y, z);
    }
  }
  const woodGeo = mergeGeometries([top, outerWall, backFix])!;
  woodGeo.computeVertexNormals();
  const uv = new THREE.Float32BufferAttribute(new Float32Array((woodGeo.attributes.position.count * 2) | 0), 2);
  woodGeo.setAttribute("uv", uv);
  projectUV(woodGeo, { meters: 0.7, rotate: true });
  const woodOut = finish(woodGeo, 8);

  const innerWall = wall(grid[K], 0.008, false);
  innerWall.computeVertexNormals();
  return { woodGeo: woodOut, innerWall: finish(innerWall, 8), inner: inn };
}

export function buildKanyon(tx: TexSet) {
  const g = new THREE.Group();
  g.name = "VC-38 Kanyon Ahşap Ayna";
  const { wood, mirror, dark } = mats(tx);
  const S = 0.002,
    CX = 395,
    CY = 1020;

  const outer = resampleLinear(
    px(
      [
        [145, 68], [250, 82], [330, 74], [420, 80], [500, 102], [560, 95], [632, 88], [652, 180],
        [638, 280], [652, 400], [640, 500], [656, 600], [662, 700], [670, 800], [676, 872], [640, 910],
        [560, 930], [470, 962], [380, 986], [290, 1002], [215, 1018], [186, 950], [170, 880], [182, 800],
        [160, 700], [154, 620], [170, 520], [160, 430], [176, 330], [130, 250], [114, 160],
      ],
      S, CX, CY,
    ),
    34,
  );
  const inner = resampleLinear(
    px(
      [
        [300, 282], [352, 245], [420, 216], [510, 206], [530, 282], [560, 400], [596, 560], [590, 680],
        [560, 762], [500, 810], [430, 850], [370, 872], [328, 850], [270, 800], [240, 750], [236, 650],
        [250, 560], [265, 460], [280, 360],
      ],
      S, CX, CY,
    ),
    34,
  );
  const ring = facetRing(outer, inner, 3, 38);
  g.add(mesh(ring.woodGeo, wood));
  g.add(mesh(ring.innerWall, dark)); // aynanın çevresindeki siyah kenar
  g.add(mesh(extrudeFlat(shapeOf(offset(ring.inner, 0.02)), 0.004, 0, { z0: 0.006 }), mirror));
  return fit(g, 1.1, 1.9, 0.08);
}

/* ------------------------------------------------------------------ */
/* VC-39 · Alevli Ahşap Ayna — 70 × 195 × 5 cm                          */
/* ------------------------------------------------------------------ */

export function buildAlevli(tx: TexSet) {
  const g = new THREE.Group();
  g.name = "VC-39 Alevli Ahşap Ayna";
  const { wood, mirror } = mats(tx);
  const S = 0.002,
    CX = 380,
    CY = 990;

  // dış kontur: beş alev ucu (sol alt, sol üst, tepe, sağ üst, sağ orta)
  const outer = smooth(
    px(
      [
        [330, 992], [262, 978], [216, 925], [204, 835], [212, 765], [226, 700], [250, 735], [262, 690],
        [250, 600], [244, 510], [254, 420], [270, 330], [281, 243], [306, 270], [326, 320], [335, 250],
        [356, 160], [388, 75], [406, 14], [428, 70], [430, 140], [442, 196], [462, 152], [470, 210],
        [490, 300], [508, 380], [516, 430], [532, 458], [552, 540], [556, 680], [542, 800], [522, 900],
        [482, 962], [420, 986],
      ],
      S, CX, CY,
    ),
    220,
  );
  const inner = smooth(
    px(
      [
        [356, 178], [386, 240], [420, 300], [450, 352], [470, 420], [472, 520], [482, 620], [496, 700],
        [500, 780], [490, 878], [462, 940], [400, 962], [330, 962], [292, 950], [268, 900], [262, 800],
        [270, 680], [264, 560], [270, 440], [296, 330], [330, 230],
      ],
      S, CX, CY,
    ),
    130,
  );
  const base = extrudeFlat(shapeOf(outer, [offset(inner, 0.032)]), 0.02, 0.012, { size: 0.012, segs: 3 });
  // aynayı çevreleyen kabarık iç şerit (alev damarı)
  const lip = extrudeFlat(shapeOf(offset(inner, 0.034), [offset(inner, 0.003)]), 0.03, 0.012, {
    size: 0.008,
    segs: 3,
  });
  g.add(mesh(finish(mergeGeometries([woodUV(base, 0.7), woodUV(lip, 0.7)])!), wood));
  g.add(mesh(extrudeFlat(shapeOf(offset(inner, 0.018)), 0.004, 0, { z0: 0.01 }), mirror));
  return fit(g, 0.7, 1.95, 0.05);
}

/* ------------------------------------------------------------------ */
/* VC-40 · Yaprak Ahşap Ayna — 65 × 190 × 6 cm (kaide ve yaprak ucu dâhil)*/
/* ------------------------------------------------------------------ */

export function buildYaprak(tx: TexSet) {
  const g = new THREE.Group();
  g.name = "VC-40 Yaprak Ahşap Ayna";
  const { wood, mirror } = mats(tx);
  const back = std({ name: "Arka panel", color: 0x3a2b20, roughness: 0.8 });
  const S = 0.00198,
    CX = 425,
    CY = 982;
  const P = (x: number, y: number) => v2((x - CX) * S, (CY - y) * S);

  // tüy/yaprak omurgası: kaideden sol kenar boyunca sağ üstteki uca
  const spine = new THREE.SplineCurve(
    [
      [372, 932], [330, 860], [300, 760], [282, 640], [290, 520], [314, 400], [336, 280], [366, 170],
      [410, 80], [474, 20],
    ].map(([x, y]) => P(x, y)),
  );

  // kaide
  const baseH = 0.14;
  g.add(box(0.31, baseH, 0.06, wood, [P(384, 0).x, baseH / 2, 0.03], { meters: 0.8, ou: 0.3 }, 0.004));

  // ayna: sağ kenar düz/yuvarlatılmış, sol kenar omurgayı izler (yaprağın altında)
  const yTop = (CY - 105) * S,
    yBot = baseH + 0.004,
    xR = P(545, 0).x,
    rc = 0.05;
  const left: V2[] = [];
  for (let i = 0; i <= 120; i++) {
    const p = spine.getPoint(i / 120);
    if (p.y > yBot + 0.01 && p.y < yTop - 0.01) left.push(v2(p.x + 0.012, p.y));
  }
  const mShape = new THREE.Shape();
  const l0 = left[0]; // en alt
  mShape.moveTo(l0.x, yBot);
  mShape.lineTo(xR - rc, yBot);
  mShape.quadraticCurveTo(xR, yBot, xR, yBot + rc);
  mShape.lineTo(xR, yTop - rc);
  mShape.quadraticCurveTo(xR, yTop, xR - rc, yTop);
  const lt = left[left.length - 1];
  mShape.lineTo(lt.x, yTop);
  for (let i = left.length - 1; i >= 0; i--) mShape.lineTo(left[i].x, left[i].y);
  mShape.lineTo(l0.x, yBot);
  g.add(mesh(extrudeFlat(mShape, 0.018, 0, { curve: 8 }), back));
  g.add(mesh(extrudeFlat(mShape, 0.004, 0.0015, { size: 0.0015, segs: 1, curve: 8, z0: 0.018 }), mirror));

  // yaprak gövdesi (arka dolgu): omurga etrafında değişken genişlik
  const N = 80;
  const lp: V2[] = [];
  const rp: V2[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = spine.getPoint(t);
    const tg = spine.getTangent(t);
    const nl = v2(-tg.y, tg.x); // sol
    const wl = (0.03 + 0.06 * Math.sin(Math.PI * Math.min(1, t * 1.2))) * (1 - Math.pow(t, 4));
    const wr = 0.036 * (1 - Math.pow(t, 3)) + 0.004;
    lp.push(p.clone().addScaledVector(nl, wl + 0.002));
    rp.push(p.clone().addScaledVector(nl, -wr));
  }
  const body = extrudeFlat(new THREE.Shape([...rp, ...lp.reverse()]), 0.022, 0.008, { size: 0.006, segs: 3 });
  const parts: THREE.BufferGeometry[] = [woodUV(body, 0.6)];

  // omurga sırtı
  const spineTube = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(spine.getSpacedPoints(30).map((p) => new THREE.Vector3(p.x, p.y, 0.036))),
    90,
    0.009,
    8,
  ).toNonIndexed();
  parts.push(woodUV(spineTube, 0.6));

  // yaprakçıklar: omurgadan sola ve sağa, yukarı yönelen oyma dilimler
  const r = rng(40);
  const leaflet = (t: number, side: 1 | -1, L: number, w: number, z: number) => {
    const p = spine.getPoint(t);
    const tg = spine.getTangent(t);
    const a = Math.atan2(tg.y, tg.x) + side * (0.34 + r() * 0.1);
    const geo = extrudeFlat(leafShape(L, w, side * 0.06, 10), 0.006, 0.006, { size: 0.004, segs: 2, curve: 4 });
    woodUV(geo, 0.5, false);
    geo.rotateZ(a);
    geo.translate(p.x, p.y, z);
    parts.push(geo);
  };
  for (let i = 0; i < 30; i++) {
    const t = 0.03 + (i / 30) * 0.95;
    const prof = Math.sin(Math.PI * Math.min(1, t * 1.15));
    leaflet(t, 1, 0.14 + 0.12 * prof, 0.036 + 0.012 * prof, 0.022 + (i % 3) * 0.005);
    if (i % 2 === 0) leaflet(t + 0.012, -1, 0.07 + 0.05 * prof, 0.026, 0.026);
  }
  g.add(mesh(finish(mergeGeometries(parts)!), wood));
  return fit(g, 0.65, 1.9, 0.06);
}

/* ------------------------------------------------------------------ */
/* VC-41 · Lale Ahşap Ayna — 75 × 185 × 30 cm (kaide dâhil)              */
/* ------------------------------------------------------------------ */

export function buildLale(tx: TexSet) {
  const g = new THREE.Group();
  g.name = "VC-41 Lale Ahşap Ayna";
  const { wood, mirror } = mats(tx);
  const S = 0.00195,
    CX = 400,
    CY = 985;
  const P = (x: number, y: number) => v2((x - CX) * S, (CY - y) * S);

  // kaide: üç katmanlı, köşeleri yuvarlatılmış tabla
  const bw = 0.69,
    bd = 0.3,
    layer = 0.024,
    bx = P(390, 0).x;
  const rr = new THREE.Shape();
  const rad = 0.05;
  rr.moveTo(-bw / 2 + rad, -bd / 2);
  rr.lineTo(bw / 2 - rad, -bd / 2);
  rr.quadraticCurveTo(bw / 2, -bd / 2, bw / 2, -bd / 2 + rad);
  rr.lineTo(bw / 2, bd / 2 - rad);
  rr.quadraticCurveTo(bw / 2, bd / 2, bw / 2 - rad, bd / 2);
  rr.lineTo(-bw / 2 + rad, bd / 2);
  rr.quadraticCurveTo(-bw / 2, bd / 2, -bw / 2, bd / 2 - rad);
  rr.lineTo(-bw / 2, -bd / 2 + rad);
  rr.quadraticCurveTo(-bw / 2, -bd / 2, -bw / 2 + rad, -bd / 2);
  const baseParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const s = 1 - i * 0.012;
    const geo = new THREE.ExtrudeGeometry(rr, {
      depth: layer - 0.006,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
      curveSegments: 8,
    });
    geo.translate(0, 0, 0.003);
    geo.scale(s, s, 1);
    geo.rotateX(-Math.PI / 2); // tabla yatay, kalınlık +Y
    geo.translate(bx, i * layer, 0);
    projectUV(geo, { meters: 0.8, ou: i * 0.3 });
    baseParts.push(geo);
  }
  const baseTop = 3 * layer;

  // ayna: hap (obround) biçimli ince yuvarlak çerçeve, kaideye oturur
  const zM = -0.06;
  const mx0 = P(378, 0).x,
    mx1 = P(592, 0).x,
    mcx = (mx0 + mx1) / 2,
    R = (mx1 - mx0) / 2;
  const mTop = (CY - 58) * S;
  const pill = (rr2: number) => {
    const pts: V2[] = [];
    const yb = baseTop + R,
      yt = mTop - R;
    for (let i = 0; i <= 24; i++) {
      const a = Math.PI + (Math.PI * i) / 24;
      pts.push(v2(mcx + rr2 * Math.cos(a), yb + rr2 * Math.sin(a) - (R - rr2) * 0));
    }
    for (let i = 0; i <= 24; i++) {
      const a = (Math.PI * i) / 24;
      pts.push(v2(mcx + rr2 * Math.cos(a), yt + rr2 * Math.sin(a)));
    }
    return pts;
  };
  const fw = 0.026;
  const frame = extrudeFlat(shapeOf(pill(R - 0.008), [pill(R - fw)]), 0.02, 0.01, { size: 0.008, segs: 4 });
  frame.translate(0, 0, zM);
  const glass = extrudeFlat(shapeOf(pill(R - fw + 0.006)), 0.004, 0, { z0: zM + 0.008 });
  g.add(mesh(glass, mirror));

  // sap
  const zS = zM + 0.045;
  const stemPts = [
    [330, 925], [346, 850], [350, 780], [334, 700], [306, 612], [286, 520], [278, 430], [274, 340],
    [286, 272], [312, 222],
  ].map(([x, y]) => {
    const p = P(x, y);
    return new THREE.Vector3(p.x, p.y, zS);
  });
  const stem = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stemPts), 70, 0.019, 10);

  // yapraklar: (taban px, uç px, genişlik px, bükülme)
  const parts: THREE.BufferGeometry[] = [...baseParts, woodUV(frame, 0.8), woodUV(stem, 0.5)];
  const leaves: [number[], number[], number, number, number][] = [
    [[330, 922], [512, 852], 46, -0.12, 0.0],
    [[332, 928], [470, 930], 30, 0.08, 0.012],
    [[346, 800], [432, 690], 60, 0.1, 0.018],
    [[344, 782], [268, 652], 42, -0.12, 0.008],
    [[312, 640], [286, 470], 26, 0.1, 0.012],
    [[322, 600], [352, 422], 32, -0.1, 0.02],
    [[352, 740], [420, 640], 34, 0.08, 0.03],
  ];
  for (const [a, b, w, bend, dz] of leaves) {
    const pa = P(a[0], a[1]),
      pb = P(b[0], b[1]);
    const L = pa.distanceTo(pb);
    const geo = extrudeFlat(leafShape(L, w * S * 1.7, bend, 14), 0.008, 0.008, { size: 0.006, segs: 3, curve: 4 });
    woodUV(geo, 0.5, false);
    geo.rotateZ(Math.atan2(pb.y - pa.y, pb.x - pa.x));
    geo.translate(pa.x, pa.y, zS - 0.012 + dz);
    parts.push(geo);
  }

  // lale (kala çiçeği) taç yaprağı + ortadaki koçan
  const spathe = smooth(
    px(
      [
        [318, 38], [362, 62], [396, 108], [414, 168], [404, 205], [370, 214], [318, 222], [284, 248],
        [262, 262], [248, 236], [230, 186], [218, 142], [236, 120], [272, 108], [300, 88],
      ],
      S, CX, CY,
    ),
    90,
  );
  const flower = extrudeFlat(shapeOf(spathe), 0.012, 0.012, { size: 0.008, segs: 4 });
  // çanak gibi hafif içbükey: kenarlar öne kıvrılsın
  {
    const c = spathe.reduce((s, p) => s.add(p), v2(0, 0)).multiplyScalar(1 / spathe.length);
    const pos = flower.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const d = Math.hypot(pos.getX(i) - c.x, pos.getY(i) - c.y);
      // kenarlar öne kıvrılır, sağ alt dudak dışa açılır
      const curl = Math.max(0, pos.getX(i) - c.x) * Math.max(0, c.y - pos.getY(i));
      pos.setZ(i, pos.getZ(i) + d * d * 2.2 + curl * 3);
    }
  }
  flower.translate(0, 0, zS - 0.01);
  parts.push(woodUV(flower, 0.5));
  const spadix = new THREE.CapsuleGeometry(0.011, 0.11, 6, 10);
  const a0 = P(296, 236),
    a1 = P(326, 152);
  spadix.rotateZ(Math.atan2(a1.y - a0.y, a1.x - a0.x) - Math.PI / 2);
  spadix.translate((a0.x + a1.x) / 2, (a0.y + a1.y) / 2, zS + 0.035);
  parts.push(woodUV(spadix, 0.5));

  g.add(mesh(finish(mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!), wood));
  return fit(g, 0.75, 1.85, 0.3);
}

/* ------------------------------------------------------------------ */
/* VC-42 · Flora Ahşap Ayna — 95 × 90 × 6 cm                            */
/* ------------------------------------------------------------------ */

export function buildFlora(tx: TexSet) {
  const g = new THREE.Group();
  g.name = "VC-42 Flora Ahşap Ayna";
  const { wood, mirror } = mats(tx);

  // yuvarlatılmış üçgen ayna: köşeler sol üst, sağ, sol alt
  const R0 = 0.2;
  const rTri = (phi: number) => R0 * (1 + 0.14 * Math.cos(3 * (phi - THREE.MathUtils.degToRad(15))));

  const parts: THREE.BufferGeometry[] = [];
  const span = THREE.MathUtils.degToRad(225);
  for (let k = 0; k < 3; k++) {
    const a0 = THREE.MathUtils.degToRad(100 + k * 120);
    const n = 56;
    const outer: V2[] = [];
    const inner: V2[] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const phi = a0 + span * u;
      const ri = rTri(phi) + 0.004;
      // taç yaprağı genişliği: baştan sona virgül biçimi
      const w = 0.008 + 0.14 * Math.pow(Math.sin(Math.PI * Math.pow(u, 1.25)), 0.55);
      outer.push(v2(Math.cos(phi) * (ri + w), Math.sin(phi) * (ri + w)));
      inner.push(v2(Math.cos(phi) * ri, Math.sin(phi) * ri));
    }
    const shape = new THREE.Shape(ccw([...outer, ...inner.reverse()]));
    const geo = extrudeFlat(shape, 0.024, 0.014, { size: 0.012, segs: 5, curve: 4 });
    // yaprak sonuna doğru kalınlaşır → bir sonraki yaprağın başını örter
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let d = Math.atan2(pos.getY(i), pos.getX(i)) - a0;
      while (d < -0.3) d += Math.PI * 2;
      const u = THREE.MathUtils.clamp(d / span, 0, 1);
      pos.setZ(i, pos.getZ(i) * (1 + 1.3 * u));
    }
    parts.push(woodUV(geo, 0.7, false));
  }
  g.add(mesh(finish(mergeGeometries(parts)!), wood));

  const glassPts: V2[] = [];
  for (let i = 0; i < 120; i++) {
    const phi = (i / 120) * Math.PI * 2;
    const r = rTri(phi) + 0.015;
    glassPts.push(v2(Math.cos(phi) * r, Math.sin(phi) * r));
  }
  g.add(mesh(extrudeFlat(shapeOf(glassPts), 0.004, 0, { z0: 0.004 }), mirror));
  return fit(g, 0.95, 0.9, 0.06);
}

export const builders: Record<string, (tx: TexSet) => THREE.Group> = {
  "silver-ahsap-ayna": buildSilver,
  "kanyon-ahsap-ayna": buildKanyon,
  "alevli-ahsap-ayna": buildAlevli,
  "yaprak-ahsap-ayna": buildYaprak,
  "lale-ahsap-ayna": buildLale,
  "flora-ahsap-ayna": buildFlora,
};
