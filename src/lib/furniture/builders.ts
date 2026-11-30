/**
 * Velora Concept — prosedürel mobilya modelleri.
 *
 * Her model gerçek ölçülerinde (metre) kurulur; orijin taban merkezindedir
 * (y = 0 zemin) ve ön yüz +Z yönüne bakar. Bu dosya yalnızca tarayıcıda
 * çalışır (doku üretimi için <canvas> kullanır) ve `npm run models`
 * komutuyla public/models altındaki GLB dosyalarını üretmek için kullanılır.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type V3 = [number, number, number];

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(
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

/** Kutu yüzeylerinin UV'lerini fiziksel ölçüye göre ölçekler (1 doku = texMeters metre). */
function worldUV(
  g: THREE.BoxGeometry,
  w: number,
  h: number,
  d: number,
  texMeters: number,
  ou = 0,
  ov = 0,
  vMeters = texMeters,
) {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(
        k,
        (uv.getX(k) * dims[f][0]) / texMeters + ou,
        (uv.getY(k) * dims[f][1]) / vMeters + ov,
      );
    }
  }
}

function box(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  pos: V3,
  tex?: { meters: number; vMeters?: number; ou?: number; ov?: number },
) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tex) worldUV(g, w, h, d, tex.meters, tex.ou ?? 0, tex.ov ?? 0, tex.vMeters);
  const m = new THREE.Mesh(g, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  return m;
}

function std(params: THREE.MeshStandardMaterialParameters & { name: string }) {
  return new THREE.MeshStandardMaterial(params);
}

/* ------------------------------------------------------------------ */
/* Dokular                                                             */
/* ------------------------------------------------------------------ */

function walnutTexture() {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    const r = rng(36);
    ctx.fillStyle = "#5b3725";
    ctx.fillRect(0, 0, w, h);
    // geniş ton bantları
    for (let i = 0; i < 16; i++) {
      const y = r() * h;
      const bh = 20 + r() * 70;
      ctx.fillStyle =
        r() > 0.5 ? `rgba(46,22,12,${0.05 + r() * 0.12})` : `rgba(150,92,56,${0.04 + r() * 0.1})`;
      ctx.fillRect(0, y, w, bh);
      if (y + bh > h) ctx.fillRect(0, y - h, w, bh);
    }
    // ince damarlar (yatayda kusursuz döşenir)
    for (let i = 0; i < 330; i++) {
      const y0 = r() * h;
      const amp = 1 + r() * 7;
      const f1 = 1 + Math.floor(r() * 3);
      const f2 = 2 + Math.floor(r() * 5);
      const p1 = r() * Math.PI * 2;
      const p2 = r() * Math.PI * 2;
      const dark = r() > 0.38;
      ctx.strokeStyle = dark
        ? `rgba(38,18,10,${0.05 + r() * 0.28})`
        : `rgba(176,112,70,${0.04 + r() * 0.16})`;
      ctx.lineWidth = 0.6 + r() * 1.8;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const t = (x / w) * Math.PI * 2;
        const y = y0 + Math.sin(t * f1 + p1) * amp + Math.sin(t * f2 + p2) * amp * 0.35;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}

function oakTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const r = rng(14);
    ctx.fillStyle = "#a88560";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x0 = r() * w;
      ctx.strokeStyle =
        r() > 0.5 ? `rgba(120,82,46,${0.06 + r() * 0.2})` : `rgba(214,174,128,${0.05 + r() * 0.16})`;
      ctx.lineWidth = 0.6 + r() * 1.6;
      ctx.beginPath();
      const amp = 1 + r() * 4;
      const p = r() * 6.28;
      for (let y = 0; y <= h; y += 8) {
        const x = x0 + Math.sin((y / h) * Math.PI * 2 + p) * amp;
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}

/** Kahverengi-krem kazayağı dokuması. */
function houndstoothTexture() {
  const tile = [
    "11110000",
    "11110000",
    "11110001",
    "11110011",
    "00011110",
    "00111100",
    "01111000",
    "11110000",
  ];
  return canvasTexture(512, 512, (ctx, w, h) => {
    const r = rng(9);
    const cell = 8; // piksel
    const n = w / cell; // 64 hücre = 8 karo
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const on = tile[y % 8][x % 8] === "1";
        const j = (r() - 0.5) * 14;
        const c = on ? [86 + j, 58 + j, 42 + j] : [214 + j, 196 + j, 170 + j];
        ctx.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    // dokuma hissi
    ctx.globalAlpha = 0.1;
    for (let i = 0; i < w; i += 4) {
      ctx.fillStyle = i % 8 === 0 ? "#000" : "#fff";
      ctx.fillRect(i, 0, 1, h);
      ctx.fillRect(0, i, w, 1);
    }
    ctx.globalAlpha = 1;
  });
}

/* ------------------------------------------------------------------ */
/* VC-36 · Arden Ahşap Konsol — 160 × 40 × 35 cm                       */
/* ------------------------------------------------------------------ */

export function buildArden() {
  const W = 1.6,
    H = 0.4,
    D = 0.35;
  const g = new THREE.Group();
  g.name = "VC-36 Arden Ahşap Konsol";
  const wood = std({ name: "Ceviz", map: walnutTexture(), roughness: 0.48, metalness: 0 });
  const dark = std({ name: "Gölge", color: 0x140c08, roughness: 0.9 });
  const tex = (ou: number, ov: number) => ({ meters: 0.9, vMeters: 0.45, ou, ov });

  const legH = 0.09;
  const t = 0.024; // gövde kalınlığı
  const bodyH = H - legH;
  const y0 = legH;

  // ayaklar
  for (const x of [-0.5, 0.5]) {
    g.add(box(0.095, legH, D * 0.78, wood, [x, legH / 2, 0], tex(x, 0.3)));
  }
  // gövde kabuğu
  g.add(box(W, t, D, wood, [0, y0 + bodyH - t / 2, 0], tex(0.1, 0.62)));
  g.add(box(W, t, D, wood, [0, y0 + t / 2, 0], tex(0.4, 0.1)));
  for (const s of [-1, 1]) {
    g.add(box(t, bodyH - 2 * t, D, wood, [s * (W / 2 - t / 2), y0 + bodyH / 2, 0], tex(0.2 * s, 0.8)));
  }
  // iç gövde (gölge)
  g.add(box(W - 2 * t, bodyH - 2 * t, D - 0.03, dark, [0, y0 + bodyH / 2, -0.012]));

  // kulpsuz ön paneller — üstte parmak boşluğu
  const innerW = W - 2 * t;
  const gap = 0.004;
  const recess = 0.02;
  const panelH = bodyH - 2 * t - recess - 0.003;
  const panelW = (innerW - gap * 5) / 4;
  for (let i = 0; i < 4; i++) {
    const x = -innerW / 2 + gap + panelW / 2 + i * (panelW + gap);
    g.add(
      box(panelW, panelH, 0.02, wood, [x, y0 + t + 0.003 + panelH / 2, D / 2 - 0.012 - 0.01], tex(i * 0.27, 0.13 + i * 0.21)),
    );
  }
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-9 · Luna Puf — 60 × 42 × 45 cm                                   */
/* ------------------------------------------------------------------ */

export function buildLuna() {
  const W = 0.6,
    D = 0.45;
  const g = new THREE.Group();
  g.name = "VC-9 Luna Puf";

  const lacquer = std({ name: "Siyah lake", color: 0x161514, roughness: 0.22, metalness: 0.05 });
  const fabricTex = houndstoothTexture();
  const fabric = std({ name: "Kazayağı kumaş", map: fabricTex, roughness: 0.95, metalness: 0 });

  // --- gövde: bükülmüş tek parça profil, derinlik boyunca çekilir ---
  const t = 0.022;
  const legX = W / 2 - t / 2; // 0.289
  const rb = 0.02;
  const R = legX - 2 * rb; // 0.249
  const bendY = 0.335;
  const yc = 0.31;

  const pts: THREE.Vector2[] = [];
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number) => {
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push(new THREE.Vector2(cx + r * Math.cos(a), cy + r * Math.sin(a)));
    }
  };
  pts.push(new THREE.Vector2(-legX, 0));
  arc(-legX + rb, bendY, rb, Math.PI, 0, 14);
  arc(0, yc, R, Math.PI, Math.PI * 2, 56);
  arc(legX - rb, bendY, rb, Math.PI, 0, 14);
  pts.push(new THREE.Vector2(legX, 0));

  const left: THREE.Vector2[] = [];
  const right: THREE.Vector2[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const tan = b.clone().sub(a).normalize();
    const nrm = new THREE.Vector2(-tan.y, tan.x);
    left.push(pts[i].clone().addScaledVector(nrm, t / 2));
    right.push(pts[i].clone().addScaledVector(nrm, -t / 2));
  }
  const frameShape = new THREE.Shape([...left, ...right.reverse()]);
  const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: D - 0.008,
    bevelEnabled: true,
    bevelSize: 0.004,
    bevelThickness: 0.004,
    bevelSegments: 2,
    curveSegments: 4,
  });
  frameGeo.translate(0, 0, -(D - 0.008) / 2);
  g.add(new THREE.Mesh(frameGeo, lacquer));

  // --- minder: yarım daire alt, hafif bombeli üst ---
  const Rc = R - t / 2 - 0.003;
  const s = new THREE.Shape();
  s.moveTo(-Rc, yc);
  s.absarc(0, yc, Rc, Math.PI, Math.PI * 2, false);
  s.lineTo(Rc, 0.362);
  s.quadraticCurveTo(Rc, 0.412, Rc - 0.055, 0.416);
  s.quadraticCurveTo(0, 0.424, -(Rc - 0.055), 0.416);
  s.quadraticCurveTo(-Rc, 0.412, -Rc, 0.362);
  s.lineTo(-Rc, yc);
  const bevel = 0.022;
  const cDepth = D - 0.03 - bevel * 2;
  const cushGeo = new THREE.ExtrudeGeometry(s, {
    depth: cDepth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 6,
    bevelOffset: -bevel,
    curveSegments: 40,
  });
  cushGeo.translate(0, 0, -cDepth / 2);
  // UV'ler metre cinsinden gelir → desen karosu ~9 mm olacak şekilde ölçekle
  const uv = cushGeo.attributes.uv as THREE.BufferAttribute;
  const k = 1 / 0.075;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k);
  g.add(new THREE.Mesh(cushGeo, fabric));

  return g;
}

/* ------------------------------------------------------------------ */
/* VC-14 · Lavin Gardırop — 180 × 280 × 55 cm                          */
/* ------------------------------------------------------------------ */

export function buildLavin() {
  const W = 1.8,
    H = 2.8,
    D = 0.55;
  const g = new THREE.Group();
  g.name = "VC-14 Lavin Gardırop";

  const white = std({ name: "Beyaz membran", color: 0xf0ede7, roughness: 0.55, metalness: 0 });
  const gapMat = std({ name: "Derz", color: 0x8d8880, roughness: 0.9 });
  const handleMat = std({ name: "Ahşap kulp", map: oakTexture(), roughness: 0.5 });

  const doorT = 0.02;
  // gövde
  g.add(box(W, H, D - doorT - 0.004, white, [0, H / 2, -(doorT + 0.004) / 2]));
  // derz arkası
  g.add(box(W - 0.03, H - 0.03, 0.004, gapMat, [0, H / 2, D / 2 - doorT - 0.002]));

  const frame = 0.018; // dış çerçeve payı
  const doorW = (W - 2 * frame) / 4;
  const gap = 0.004;
  const zDoor = D / 2 - doorT / 2;
  const zRaise = D / 2 + 0.004;

  // dış çerçeve
  g.add(box(frame, H, doorT, white, [-W / 2 + frame / 2, H / 2, zDoor]));
  g.add(box(frame, H, doorT, white, [W / 2 - frame / 2, H / 2, zDoor]));
  g.add(box(W, frame, doorT, white, [0, H - frame / 2, zDoor]));
  g.add(box(W, 0.02, doorT, white, [0, 0.01, zDoor]));

  const zones: [number, number, "flute" | "plain"][] = [
    [0.024, 0.83, "flute"],
    [0.836, 1.06, "plain"],
    [1.066, H - frame - 0.004, "plain"],
  ];

  const ribs: THREE.BufferGeometry[] = [];
  const borders: THREE.BufferGeometry[] = [];
  const bw = 0.011; // ince çerçeve
  const addBox = (arr: THREE.BufferGeometry[], w: number, h: number, d: number, p: V3) => {
    const b = new THREE.BoxGeometry(w, h, d);
    b.translate(p[0], p[1], p[2]);
    arr.push(b);
  };

  for (let i = 0; i < 4; i++) {
    const cx = -W / 2 + frame + doorW / 2 + i * doorW;
    const w = doorW - gap;
    for (const [ya, yb, kind] of zones) {
      const h = yb - ya;
      const cy = (ya + yb) / 2;
      g.add(box(w, h, doorT, white, [cx, cy, zDoor]));
      // ince kabartma çerçeve
      addBox(borders, w, bw, 0.008, [cx, yb - bw / 2, zRaise]);
      addBox(borders, w, bw, 0.008, [cx, ya + bw / 2, zRaise]);
      addBox(borders, bw, h, 0.008, [cx - w / 2 + bw / 2, cy, zRaise]);
      addBox(borders, bw, h, 0.008, [cx + w / 2 - bw / 2, cy, zRaise]);
      if (kind === "flute") {
        const inner = w - 2 * bw - 0.008;
        const pitch = 0.0155;
        const n = Math.floor(inner / pitch);
        const start = cx - ((n - 1) * pitch) / 2;
        for (let r = 0; r < n; r++) {
          const c = new THREE.CylinderGeometry(0.0052, 0.0052, h - 2 * bw - 0.006, 6, 1, false, -Math.PI / 2, Math.PI);
          c.rotateY(Math.PI / 2);
          c.translate(start + r * pitch, cy, D / 2);
          ribs.push(c);
        }
      }
    }
  }
  g.add(new THREE.Mesh(mergeGeometries(borders)!, white));
  g.add(new THREE.Mesh(mergeGeometries(ribs)!, white));

  // uzun ahşap kulplar: 1|2 ve 3|4 kapak birleşimlerinde çift çubuk
  for (const seam of [-doorW, doorW]) {
    for (const s of [-1, 1]) {
      g.add(
        box(0.026, 0.86, 0.03, handleMat, [seam + s * 0.0165, 0.99, D / 2 + 0.015 + 0.008], {
          meters: 0.5,
          ou: s * 0.3,
        }),
      );
    }
  }
  return g;
}

/* ------------------------------------------------------------------ */
/* VC-29 · Mokka Kahve Köşesi — 130 × 220 × 40 cm                      */
/* ------------------------------------------------------------------ */

export function buildMokka() {
  const W = 1.3,
    H = 2.2,
    D = 0.4;
  const g = new THREE.Group();
  g.name = "VC-29 Mokka Kahve Köşesi";

  const body = std({ name: "Gri-bej MDFLam", color: 0xb7b0a6, roughness: 0.62 });
  const inner = std({
    name: "İç yüzey",
    color: 0xc3bbae,
    roughness: 0.7,
    emissive: 0xffa55c,
    emissiveIntensity: 0.07,
  });
  const top = std({ name: "Tezgâh", color: 0x8f8880, roughness: 0.4 });
  const dark = std({ name: "Antrasit çerçeve", color: 0x2a2928, roughness: 0.45, metalness: 0.3 });
  const shadow = std({ name: "Derz", color: 0x1b1a19, roughness: 0.9 });
  const glass = std({
    name: "Cam",
    color: 0xdfe6e6,
    roughness: 0.04,
    metalness: 0.1,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const led = std({
    name: "Sıcak LED",
    color: 0xffc98a,
    emissive: 0xffb061,
    emissiveIntensity: 3.2,
    roughness: 0.4,
  });
  const ceramicD = std({ name: "Koyu seramik", color: 0x3a3836, roughness: 0.35, metalness: 0.2 });
  const ceramicW = std({ name: "Beyaz seramik", color: 0xf2efe9, roughness: 0.3 });
  const brass = std({ name: "Pirinç", color: 0xb98a4a, roughness: 0.3, metalness: 0.85 });

  const side = 0.05;
  const back = 0.018;
  const yPlinth = 0.155;
  const yDoorTop = 0.72;
  const yDrawerB = 0.745;
  const yDrawerT = 0.88;
  const yTopB = 0.895;
  const yTopT = 0.925;
  const yUpperB = 1.455;
  const yUpperT = 2.09;
  const innerW = W - 2 * side;
  const zFront = D / 2;

  // yanlar, arka, üst alınlık, baza
  for (const s of [-1, 1]) g.add(box(side, H, D, body, [s * (W / 2 - side / 2), H / 2, 0]));
  g.add(box(innerW, H, back, inner, [0, H / 2, -D / 2 + back / 2]));
  g.add(box(innerW, H - yUpperT, D, body, [0, (H + yUpperT) / 2, 0]));
  g.add(box(innerW, yPlinth, D, body, [0, yPlinth / 2, 0]));

  // alt gövde + derz arkası
  g.add(box(innerW, yTopB - yPlinth, D - 0.03, body, [0, (yTopB + yPlinth) / 2, -0.015]));
  g.add(box(innerW, yTopB - yPlinth, 0.004, shadow, [0, (yTopB + yPlinth) / 2, zFront - 0.024]));

  // alt kapaklar (3) ve çekmece
  const dT = 0.02;
  const gap = 0.012;
  const doorW = (innerW - gap * 2) / 3;
  for (let i = 0; i < 3; i++) {
    const x = -innerW / 2 + doorW / 2 + i * (doorW + gap);
    g.add(box(doorW, yDoorTop - yPlinth - 0.004, dT, body, [x, (yDoorTop + yPlinth) / 2, zFront - dT / 2]));
  }
  g.add(box(innerW, yDrawerT - yDrawerB, dT, body, [0, (yDrawerT + yDrawerB) / 2, zFront - dT / 2]));

  // tezgâh
  g.add(box(innerW, yTopT - yTopB, D - back, top, [0, (yTopT + yTopB) / 2, back / 2]));

  // niş: priz + sağ iç LED
  g.add(box(0.15, 0.055, 0.006, dark, [0.2, 1.07, -D / 2 + back + 0.003]));
  g.add(box(0.006, yUpperB - yTopT - 0.04, 0.012, led, [innerW / 2 - 0.004, (yUpperB + yTopT) / 2, 0.06]));

  // sol yan dış LED şeridi (tam boy)
  g.add(box(0.004, H - 0.06, 0.012, led, [-W / 2 - 0.001, H / 2, zFront - 0.035]));

  // üst vitrin: taban, dikmeler, raflar
  const shelfT = 0.018;
  g.add(box(innerW, 0.022, D - back, body, [0, yUpperB + 0.011, back / 2]));
  const colW = innerW / 3;
  for (const x of [-colW / 2, colW / 2]) {
    g.add(box(shelfT, yUpperT - yUpperB, D - back - 0.03, body, [x, (yUpperT + yUpperB) / 2, back / 2 - 0.015]));
  }
  const shelfY = (yUpperB + yUpperT) / 2 + 0.01;
  for (let i = 0; i < 3; i++) {
    const x = -innerW / 2 + colW / 2 + i * colW;
    g.add(box(colW - shelfT, shelfT, D - back - 0.05, inner, [x, shelfY, back / 2 - 0.025]));
    // vitrin içi dikey LED
    if (i > 0) {
      g.add(box(0.006, yUpperT - yUpperB - 0.06, 0.01, led, [x + colW / 2 - shelfT / 2 - 0.004, (yUpperT + yUpperB) / 2 + 0.01, 0.07]));
    }
  }

  // cam kapaklar
  const fb = 0.028;
  const fT = 0.02;
  const gh = yUpperT - yUpperB - 0.006;
  const gy = (yUpperT + yUpperB) / 2;
  for (let i = 0; i < 3; i++) {
    const x = -innerW / 2 + colW / 2 + i * colW;
    const w = colW - 0.004;
    const z = zFront - fT / 2;
    g.add(box(w, fb, fT, dark, [x, gy + gh / 2 - fb / 2, z]));
    g.add(box(w, fb, fT, dark, [x, gy - gh / 2 + fb / 2, z]));
    g.add(box(fb, gh - 2 * fb, fT, dark, [x - w / 2 + fb / 2, gy, z]));
    g.add(box(fb, gh - 2 * fb, fT, dark, [x + w / 2 - fb / 2, gy, z]));
    const pane = box(w - 2 * fb, gh - 2 * fb, 0.005, glass, [x, gy, z]);
    pane.renderOrder = 2;
    g.add(pane);
  }

  // küçük aksesuarlar
  const cup = (mat: THREE.Material, p: V3, sc = 1) => {
    const prof = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.022, 0.0),
      new THREE.Vector2(0.03, 0.012),
      new THREE.Vector2(0.038, 0.052),
      new THREE.Vector2(0.034, 0.052),
      new THREE.Vector2(0.027, 0.014),
      new THREE.Vector2(0.0, 0.008),
    ];
    const c = new THREE.Mesh(new THREE.LatheGeometry(prof, 20), mat);
    c.scale.setScalar(sc);
    c.position.set(p[0], p[1], p[2]);
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * sc, 0.04 * sc, 0.006, 24), mat);
    saucer.position.set(p[0], p[1] + 0.003, p[2]);
    g.add(saucer, c);
  };
  const pot = (mat: THREE.Material, p: V3) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), mat);
    b.scale.set(1, 0.8, 1);
    b.position.set(p[0], p[1] + 0.044, p[2]);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), mat);
    lid.position.set(p[0], p[1] + 0.095, p[2]);
    g.add(b, lid);
  };
  const colX = (i: number) => -innerW / 2 + colW / 2 + i * colW;
  const lowY = yUpperB + 0.022;
  const upY = shelfY + shelfT / 2;
  cup(ceramicD, [colX(0) - 0.07, upY, 0.0]);
  cup(ceramicD, [colX(0) + 0.08, upY, -0.02]);
  cup(ceramicW, [colX(1), upY, 0.0], 1.1);
  pot(brass, [colX(2), upY, -0.01]);
  g.add(box(0.07, 0.11, 0.07, brass, [colX(0) - 0.05, lowY + 0.055, -0.02]));
  cup(ceramicD, [colX(1) - 0.02, lowY, 0.0]);
  pot(ceramicW, [colX(2) + 0.02, lowY, 0.0]);
  // tezgâh üstü
  cup(ceramicW, [-0.02, yTopT, 0.03], 1.25);
  cup(ceramicW, [0.1, yTopT, 0.0], 1.25);
  const dripBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.11, 24), ceramicD);
  dripBase.position.set(-0.3, yTopT + 0.055, 0);
  const dripTop = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.03, 0.09, 24), ceramicD);
  dripTop.position.set(-0.3, yTopT + 0.165, 0);
  g.add(dripBase, dripTop);

  return g;
}

export const builders: Record<string, () => THREE.Group> = {
  "mokka-kahve-kosesi": buildMokka,
  "arden-ahsap-konsol": buildArden,
  "luna-puf": buildLuna,
  "lavin-gardirop": buildLavin,
};
