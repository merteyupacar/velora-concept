"use client";

import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows, Environment, OrbitControls, useGLTF, useTexture } from "@react-three/drei";
import { EffectComposer, N8AO, SMAA } from "@react-three/postprocessing";
import { PathTracer } from "./PathTrace";
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { boundMode, constrain, useStudio, type FloorKind, type PlacedItem, type StudioProduct } from "./store";
import { floorMeters } from "./textures";

let canvasEl: HTMLCanvasElement | null = null;

const nextFrames = (n = 2) =>
  new Promise<void>((resolve) => {
    const step = (k: number) => (k <= 0 ? resolve() : requestAnimationFrame(() => step(k - 1)));
    step(n);
  });

/** Sahnenin (fotoğraf modunda fotoğrafla birlikte) JPEG görüntüsünü üretir. */
export async function captureStage(): Promise<Blob | null> {
  const canvas = canvasEl;
  if (!canvas) return null;
  const s = useStudio.getState();
  const hadGrid = s.photo.grid;
  s.select(null);
  if (hadGrid) s.setPhoto({ grid: false });
  await nextFrames(3);

  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "#e9e0d2";
  ctx.fillRect(0, 0, out.width, out.height);
  if (s.mode === "foto" && s.photoUrl) {
    const img = new Image();
    img.src = s.photoUrl;
    await img.decode();
    ctx.drawImage(img, 0, 0, out.width, out.height);
  }
  ctx.drawImage(canvas, 0, 0);

  const pad = Math.round(out.width * 0.022);
  ctx.font = `600 ${Math.max(12, Math.round(out.width * 0.013))}px sans-serif`;
  ctx.textBaseline = "bottom";
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 6;
  ctx.fillText("VELORA CONCEPT · Evinde Dene", pad, out.height - pad);

  if (hadGrid) useStudio.getState().setPhoto({ grid: true });
  return new Promise((resolve) => out.toBlob(resolve, "image/jpeg", 0.92));
}

/* ------------------------------------------------------------------ */

/** Etiket ve seçim çerçevesi bu katmanda çizilir; temas gölgesi kamerası onları görmez. */
const OVERLAY_LAYER = 1;

/** Gökyüzü ışık haritasındaki güneşin yönü (eşdikdörtgen haritada u≈0,60, yükseklik ≈49°). */
const SUN_DIR = new THREE.Vector3(0.53, 0.755, 0.387).normalize();

function Lights() {
  const mode = useStudio((s) => s.mode);
  // ölçülü odada güneş, gökyüzündeki güneşle aynı yönden, sağ duvardaki pencereden girer
  const sun: [number, number, number] = mode === "olcu" ? (SUN_DIR.clone().multiplyScalar(9).toArray() as [number, number, number]) : [-3.2, 6, 2.4];
  return (
    <>
      <hemisphereLight args={["#fff4e6", "#c9b39a", mode === "olcu" ? 0.38 : 0.14]} />
      <directionalLight
        position={sun}
        intensity={mode === "olcu" ? 3.6 : 2.4}
        color="#fff1df"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
        shadow-camera-near={0.5}
        shadow-camera-far={30}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
      />
      {/* güneşli bir bahçeden alınmış gerçek gökyüzü ışığı: yansımalar ve yumuşak dolgu ışığı */}
      <Suspense fallback={null}>
        <Environment files="/hdri/sunny_garden_1k.hdr" environmentIntensity={mode === "olcu" ? 0.5 : 0.5} />
      </Suspense>
    </>
  );
}

function CameraRig() {
  const get = useThree((s) => s.get);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const mode = useStudio((s) => s.mode);
  const view = useStudio((s) => s.view);
  const nonce = useStudio((s) => s.viewNonce);
  const photo = useStudio((s) => s.photo);
  const ownRoom = useStudio((s) => s.activeRoomId !== null);
  const roomDepth = useStudio((s) => s.room.depth);

  useEffect(() => {
    get().camera.layers.enable(OVERLAY_LAYER);
  }, [get]);

  // serbest kamera: mod / görünüm değişince yeniden kadrajla
  useEffect(() => {
    if (mode === "foto") return;
    const camera = get().camera as THREE.PerspectiveCamera;
    const { room, scanSize } = useStudio.getState();
    const span =
      mode === "olcu" ? Math.max(room.width, room.depth) : scanSize ? Math.max(scanSize[0], scanSize[2]) : 5;
    const h = mode === "olcu" ? room.height : scanSize ? scanSize[1] : 2.6;
    camera.rotation.order = "XYZ";
    const inside = view === "ic" && mode === "olcu";
    camera.fov = inside ? 64 : 42;
    const target: [number, number, number] = inside
      ? [0, 1.0, -room.depth / 2 + 0.4]
      : [0, view === "ust" ? 0 : h * 0.34, 0];
    if (inside) camera.position.set(-room.width * 0.08, 1.5, room.depth / 2 - 0.12);
    else if (view === "ust") camera.position.set(0, span * 1.75 + h, 0.01);
    else camera.position.set(span * 0.82, h * 0.9 + span * 0.32, span * 1.28);
    camera.updateProjectionMatrix();
    if (controls) {
      controls.target.set(...target);
      controls.update();
    } else {
      camera.lookAt(...target);
    }
  }, [mode, view, nonce, get, controls]);

  // fotoğraf modu: sabit kamera, fotoğrafın perspektifine göre ayarlanır
  useEffect(() => {
    if (mode !== "foto") return;
    const camera = get().camera as THREE.PerspectiveCamera;
    // "Odam": fotoğraf, odanın ön duvarının önünden çekilmiş kabul edilir (3D oda ile aynı koordinatlar)
    camera.position.set(0, photo.camHeight, ownRoom ? roomDepth / 2 - 0.05 : 0);
    camera.rotation.order = "YXZ";
    camera.rotation.set(THREE.MathUtils.degToRad(photo.pitch), 0, 0);
    camera.fov = photo.fov;
    camera.updateProjectionMatrix();
  }, [mode, photo.camHeight, photo.pitch, photo.fov, get, ownRoom, roomDepth]);

  return null;
}

/* ------------------------------ Ölçülü oda ------------------------------ */

/**
 * Ekranda sabit boyutta duran etiket. DOM yerine sprite olarak çizilir;
 * böylece sahne söküldüğünde tarayıcı düğümleriyle çakışmaz.
 */
function Label({
  position,
  text,
  variant = "dark",
  onTop = false,
}: {
  position: [number, number, number];
  text: string;
  variant?: "dark" | "accent";
  onTop?: boolean;
}) {
  const { texture, aspect } = useMemo(() => {
    const fs = 44;
    const padX = 34;
    const h = 84;
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d")!;
    const font = `700 ${fs}px ${getComputedStyle(document.body).fontFamily || "sans-serif"}`;
    ctx.font = font;
    const w = Math.ceil(ctx.measureText(text).width) + padX * 2;
    c.width = w;
    c.height = h;
    ctx.font = font;
    ctx.fillStyle = variant === "accent" ? "#8f6331" : "rgba(30,21,17,0.86)";
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = variant === "accent" ? "#ffffff" : "#f8f1e7";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(text, w / 2, h / 2 + 3);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return { texture: t, aspect: w / h };
  }, [text, variant]);
  useEffect(() => () => texture.dispose(), [texture]);

  const size = 0.021;
  return (
    <sprite position={position} scale={[size * aspect, size, 1]} renderOrder={onTop ? 20 : 5} layers={OVERLAY_LAYER}>
      <spriteMaterial map={texture} sizeAttenuation={false} depthTest={!onTop} depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

function Floor({ kind, w, d }: { kind: FloorKind; w: number; d: number }) {
  const [diff, nor, rough] = useTexture([
    `/textures/floor_${kind}_diff.jpg`,
    `/textures/floor_${kind}_nor.jpg`,
    `/textures/floor_${kind}_rough.jpg`,
  ]);
  const maps = useMemo(() => {
    const m = floorMeters[kind];
    return [diff, nor, rough].map((src, i) => {
      const t = src.clone();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(w / m, d / m);
      t.anisotropy = 8;
      t.colorSpace = i === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.needsUpdate = true;
      return t;
    });
  }, [diff, nor, rough, kind, w, d]);
  useEffect(() => () => maps.forEach((t) => t.dispose()), [maps]);

  return (
    <mesh rotation-x={-Math.PI / 2} receiveShadow>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial
        map={maps[0]}
        normalMap={maps[1]}
        roughnessMap={maps[2]}
        roughness={kind === "mermer" ? 0.55 : 0.9}
        normalScale={[0.7, 0.7]}
      />
    </mesh>
  );
}

const SILL = 0.42;
function windowSize(len: number, h: number): [number, number] | null {
  const ww = Math.min(2.6, len - 0.8);
  const wh = Math.min(2.0, h - SILL - 0.3);
  return ww < 0.6 || wh < 0.5 ? null : [ww, wh];
}

/** Duvar yüzeyi: pencereli duvarda boşluğun çevresindeki dört parça [x, y, genişlik, yükseklik]. */
function wallPanels(hasWindow: boolean, len: number, h: number): [number, number, number, number][] {
  const win = hasWindow ? windowSize(len, h) : null;
  if (!win) return [[0, h / 2, len, h]];
  const [ww, wh] = win;
  const top = SILL + wh;
  const side = (len - ww) / 2;
  return [
    [0, SILL / 2, len, SILL],
    [0, (top + h) / 2, len, h - top],
    [-(ww + side) / 2, SILL + wh / 2, side, wh],
    [(ww + side) / 2, SILL + wh / 2, side, wh],
  ];
}

/** Tül perde: dalgalı, yarı saydam bir kumaş paneli. */
function Sheer({ width, height, x }: { width: number; height: number; x: number }) {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(width, height, 64, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) / width + 0.5;
      pos.setZ(i, 0.035 * Math.sin(u * Math.PI * 9) + 0.012 * Math.sin(u * Math.PI * 23));
    }
    g.computeVertexNormals();
    return g;
  }, [width, height]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} position={[x, height / 2 + 0.02, 0.16]} castShadow={false} receiveShadow>
      <meshStandardMaterial color="#fbf8f2" roughness={0.9} transparent opacity={0.58} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  );
}

/** Sağ duvardaki büyük pencere: derin pervaz, çerçeve, dışarıda bahçe manzarası ve tül perdeler. */
function WindowOnWall({ len, h }: { len: number; h: number }) {
  const view = useTexture("/textures/window_view.jpg");
  const win = windowSize(len, h);
  if (!win) return null;
  const [ww, wh] = win;
  const cy = SILL + wh / 2;
  const f = 0.05; // kasa
  const reveal = 0.18; // duvar kalınlığı
  const frame = "#f4f2ee";
  const bars: [number, number, number, number][] = [
    [0, cy + wh / 2 - f / 2, ww, f],
    [0, cy - wh / 2 + f / 2, ww, f],
    [-ww / 2 + f / 2, cy, f, wh],
    [ww / 2 - f / 2, cy, f, wh],
    [0, cy, f * 0.8, wh],
  ];
  const viewW = 14;
  const viewH = viewW * (956 / 1800);
  return (
    <group>
      {/* pervaz: pencere boşluğunun iç yüzleri */}
      <mesh position={[0, SILL, -reveal / 2]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[ww, reveal]} />
        <meshStandardMaterial color="#efece6" roughness={0.6} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, SILL + wh, -reveal / 2]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[ww, reveal]} />
        <meshStandardMaterial color="#efece6" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      {[-1, 1].map((sgn) => (
        <mesh key={sgn} position={[(sgn * ww) / 2, cy, -reveal / 2]} rotation-y={(-sgn * Math.PI) / 2}>
          <planeGeometry args={[reveal, wh]} />
          <meshStandardMaterial color="#efece6" roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {/* doğrama */}
      <group position={[0, 0, -reveal + 0.03]}>
        {bars.map(([x, y, bw, bh], i) => (
          <mesh key={i} position={[x, y, 0]} castShadow>
            <boxGeometry args={[bw, bh, 0.06]} />
            <meshStandardMaterial color={frame} roughness={0.45} />
          </mesh>
        ))}
      </group>
      {/* dışarıdaki manzara (kendi ışığıyla parlayan bir pano) */}
      <mesh position={[0, cy + 0.6, -5.5]} userData={{ ptView: true }}>
        <planeGeometry args={[viewW, viewH]} />
        <meshStandardMaterial color="#000000" emissive="#ffffff" emissiveMap={view} emissiveIntensity={1.05} toneMapped={false} />
      </mesh>
      {/* tül perdeler */}
      <Sheer width={0.85} height={h - 0.06} x={-ww / 2 - 0.2} />
      <Sheer width={0.85} height={h - 0.06} x={ww / 2 + 0.2} />
    </group>
  );
}

function ParamRoom() {
  const room = useStudio((s) => s.room);
  const { width: w, depth: d, height: h } = room;

  // içe bakan duvarlar: kameraya yakın olanlar kendiliğinden görünmez olur
  const walls: { key: string; pos: [number, number, number]; rot: number; len: number }[] = [
    { key: "arka", pos: [0, 0, -d / 2], rot: 0, len: w },
    { key: "on", pos: [0, 0, d / 2], rot: Math.PI, len: w },
    { key: "sol", pos: [-w / 2, 0, 0], rot: Math.PI / 2, len: d },
    { key: "sag", pos: [w / 2, 0, 0], rot: -Math.PI / 2, len: d },
  ];
  const fmt = (v: number) => `${v.toFixed(2).replace(".", ",")} m`;
  const plasterSrc = useTexture("/textures/floor_beton_nor.jpg");
  const plaster = useMemo(() => {
    const t = plasterSrc.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.repeat.set(2.2, 2.2);
    t.needsUpdate = true;
    return t;
  }, [plasterSrc]);

  return (
    <group>
      <Suspense
        fallback={
          <mesh rotation-x={-Math.PI / 2} receiveShadow>
            <planeGeometry args={[w, d]} />
            <meshStandardMaterial color="#cdbfa9" roughness={0.8} />
          </mesh>
        }
      >
        <Floor kind={room.floor} w={w} d={d} />
      </Suspense>
      {walls.map((wl) => (
        <group key={wl.key} position={wl.pos} rotation-y={wl.rot}>
          {wallPanels(wl.key === "sag", wl.len, h).map(([x, y, pw, ph], i) => (
            <mesh key={i} position={[x, y, 0]} receiveShadow castShadow userData={{ ptWall: true }}>
              <planeGeometry args={[pw, ph]} />
              <meshStandardMaterial
                color={room.wall}
                roughness={0.92}
                normalMap={plaster}
                normalScale={new THREE.Vector2(0.35, 0.35)}
                shadowSide={THREE.DoubleSide}
              />
            </mesh>
          ))}
          <mesh position={[0, 0.045, 0.006]}>
            <planeGeometry args={[wl.len, 0.09]} />
            <meshStandardMaterial color="#f8f5ef" roughness={0.6} />
          </mesh>
          {wl.key === "sag" && (
            <Suspense fallback={null}>
              <WindowOnWall len={wl.len} h={h} />
            </Suspense>
          )}
        </group>
      ))}
      {/* tavan: yalnızca içeriden görünür */}
      <mesh rotation-x={Math.PI / 2} position={[0, h, 0]} castShadow userData={{ ptWall: true }}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#f7f5f0" roughness={0.95} shadowSide={THREE.DoubleSide} />
      </mesh>
      <Label position={[0, 0.02, d / 2 + 0.22]} text={fmt(w)} />
      <Label position={[w / 2 + 0.22, 0.02, 0]} text={fmt(d)} />
    </group>
  );
}

/* ------------------------------ 3D tarama ------------------------------ */

class ScanBoundary extends Component<{ children: ReactNode; resetKey: string | null }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    const s = useStudio.getState();
    s.loadScan(null);
    s.setScanError("Dosya okunamadı. Lütfen .glb biçiminde bir 3D tarama yükleyin.");
  }
  componentDidUpdate(prev: { resetKey: string | null }) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function ScanModel({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  const scan = useStudio((s) => s.scan);

  const box = useMemo(() => {
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.receiveShadow = true;
    });
    const bb = new THREE.Box3().setFromObject(scene);
    return { center: bb.getCenter(new THREE.Vector3()), min: bb.min.clone(), size: bb.getSize(new THREE.Vector3()) };
  }, [scene]);

  useEffect(() => {
    const st = useStudio.getState();
    st.setScanSize([box.size.x, box.size.y, box.size.z]);
    st.setView("perspektif");
    return () => useGLTF.clear(url);
  }, [box, url]);

  return (
    <group rotation-y={scan.rot} scale={scan.scale} position-y={-scan.lift}>
      <group position={[-box.center.x, -box.min.y, -box.center.z]}>
        <primitive object={scene} />
      </group>
    </group>
  );
}

function ScanStage() {
  const url = useStudio((s) => s.scanUrl);
  return (
    <>
      {!url && (
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <circleGeometry args={[4.5, 64]} />
          <meshStandardMaterial color="#ddd2c1" roughness={0.9} />
        </mesh>
      )}
      {url && (
        <ScanBoundary resetKey={url}>
          <Suspense fallback={null}>
            <ScanModel url={url} />
          </Suspense>
        </ScanBoundary>
      )}
    </>
  );
}

/* ------------------------------ Fotoğraf ------------------------------ */

function PhotoFloor() {
  const grid = useStudio((s) => s.photo.grid);
  const ownRoom = useStudio((s) => s.activeRoomId !== null);
  const rw = useStudio((s) => s.room.width);
  const rd = useStudio((s) => s.room.depth);
  // 50 cm'lik kareler: zemini fotoğrafa hizalamak için kılavuz
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.strokeStyle = "#e8b44f";
    ctx.lineWidth = 5;
    ctx.strokeRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(32, 32);
    t.anisotropy = 16;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[80, 80]} />
        <shadowMaterial transparent opacity={0.36} />
      </mesh>
      {grid && (
        <mesh rotation-x={-Math.PI / 2} position={ownRoom ? [0, 0.003, 0] : [0, 0.003, -7.5]} layers={OVERLAY_LAYER}>
          <planeGeometry args={ownRoom ? [rw, rd] : [16, 16]} />
          <meshBasicMaterial
            map={tex}
            map-repeat={ownRoom ? [rw / 0.5, rd / 0.5] : [32, 32]}
            transparent
            opacity={0.75}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      )}
    </>
  );
}

/* ------------------------------ Mobilya ------------------------------ */

const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();

function Furniture({ item, product }: { item: PlacedItem; product: StudioProduct }) {
  const { scene } = useGLTF(product.model_url!);
  const selected = useStudio((s) => s.selectedId === item.id);
  const drag = useRef<{ dx: number; dz: number } | null>(null);

  const object = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.Material;
      m.castShadow = !mat.transparent;
      m.receiveShadow = true;
    });
    return c;
  }, [scene]);

  const w = product.width_cm / 100;
  const d = product.depth_cm / 100;
  const h = product.height_cm / 100;

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    const st = useStudio.getState();
    e.stopPropagation();
    st.select(item.id);
    if (!e.ray.intersectPlane(floorPlane, hit)) return;
    drag.current = { dx: item.x - hit.x, dz: item.z - hit.z };
    st.setDragging(true);
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return;
    e.stopPropagation();
    if (!e.ray.intersectPlane(floorPlane, hit)) return;
    const st = useStudio.getState();
    const [x, z] = constrain(boundMode(st), st.room, product, hit.x + drag.current.dx, hit.z + drag.current.dz, item.rot);
    st.moveItem(item.id, x, z);
  };
  const onUp = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return;
    drag.current = null;
    useStudio.getState().setDragging(false);
    (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
  };

  const b = 0.018;
  return (
    <group
      position={[item.x, item.y ?? 0, item.z]}
      rotation-y={item.rot}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerOver={() => (document.body.style.cursor = "grab")}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      <primitive object={object} />
      {selected && (
        <>
          <group position-y={0.006}>
            <mesh rotation-x={-Math.PI / 2} layers={OVERLAY_LAYER}>
              <planeGeometry args={[w + 0.14, d + 0.14]} />
              <meshBasicMaterial color="#e8b44f" transparent opacity={0.13} depthWrite={false} />
            </mesh>
            {(
              [
                [0, (d + 0.14) / 2, w + 0.14 + b, b],
                [0, -(d + 0.14) / 2, w + 0.14 + b, b],
                [(w + 0.14) / 2, 0, b, d + 0.14],
                [-(w + 0.14) / 2, 0, b, d + 0.14],
              ] as const
            ).map(([x, z, sx, sz], i) => (
              <mesh key={i} rotation-x={-Math.PI / 2} position={[x, 0.001, z]} layers={OVERLAY_LAYER}>
                <planeGeometry args={[sx, sz]} />
                <meshBasicMaterial color="#e8b44f" depthWrite={false} />
              </mesh>
            ))}
          </group>
          <Label
            position={[0, h + 0.16, 0]}
            text={`${product.width_cm} × ${product.depth_cm} × ${product.height_cm} cm`}
            variant="accent"
            onTop
          />
        </>
      )}
    </group>
  );
}

/* ------------------------------ Sahne ------------------------------ */

export default function Scene({ catalog }: { catalog: Map<string, StudioProduct> }) {
  const mode = useStudio((s) => s.mode);
  const items = useStudio((s) => s.items);
  const dragging = useStudio((s) => s.dragging);
  const renderActive = useStudio((s) => s.renderActive);
  const ownRoom = useStudio((s) => s.activeRoomId !== null);
  // temas gölgesi yalnızca yerleşim değişince yeniden hesaplanır (her karede değil)
  const shadowKey = items.map((i) => `${i.slug}:${i.x.toFixed(3)}:${i.z.toFixed(3)}:${i.rot.toFixed(3)}`).join("|");
  const isPhoto = mode === "foto";

  useEffect(
    () => () => {
      canvasEl = null;
      document.body.style.cursor = "";
    },
    [],
  );

  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
      camera={{ fov: 42, near: 0.05, far: 90, position: [3.6, 3.6, 5.6] }}
      onCreated={({ gl }) => {
        canvasEl = gl.domElement;
        gl.toneMapping = THREE.NeutralToneMapping;
        gl.toneMappingExposure = 1.0;
      }}
      onPointerMissed={() => useStudio.getState().select(null)}
      style={{ touchAction: "none" }}
    >
      {!isPhoto && <color attach="background" args={["#e9e0d2"]} />}
      <Lights />
      <CameraRig />
      {mode === "olcu" && <ParamRoom />}
      {mode === "tarama" && <ScanStage />}
      {mode !== "tarama" && items.length > 0 && (
        <ContactShadows
          key={dragging ? "surukleniyor" : shadowKey}
          frames={dragging ? Infinity : 240}
          userData={{ ptHide: true }}
          position={[0, 0.004, isPhoto && !ownRoom ? -4 : 0]}
          scale={isPhoto ? 16 : 12}
          resolution={1024}
          far={0.7}
          blur={1.4}
          opacity={0.7}
          color="#1a120c"
        />
      )}
      {isPhoto && <PhotoFloor />}
      {items.map((it) => {
        const p = catalog.get(it.slug);
        if (!p?.model_url) return null;
        return (
          <Suspense key={it.id} fallback={null}>
            <Furniture item={it} product={p} />
          </Suspense>
        );
      })}
      {renderActive ? (
        <PathTracer />
      ) : (
        !isPhoto && (
          <EffectComposer multisampling={0} enableNormalPass={false}>
            <N8AO aoRadius={0.6} distanceFalloff={0.6} intensity={2.2} quality="medium" halfRes color="#2a1d14" />
            <SMAA />
          </EffectComposer>
        )
      )}
      {!isPhoto && (
        <OrbitControls
          makeDefault
          enabled={!dragging}
          enableDamping
          dampingFactor={0.09}
          minDistance={0.6}
          maxDistance={20}
          maxPolarAngle={Math.PI / 2 - 0.03}
        />
      )}
    </Canvas>
  );
}
