"use client";

import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls, useGLTF } from "@react-three/drei";
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { constrain, useStudio, type PlacedItem, type StudioProduct } from "./store";
import { floorTexture } from "./textures";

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

function Lights() {
  return (
    <>
      <hemisphereLight args={["#ffffff", "#cbbba6", 0.62]} />
      <directionalLight
        position={[3.5, 6.5, 4.5]}
        intensity={1.5}
        color="#fff1de"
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
      <Environment resolution={128} environmentIntensity={0.55}>
        <color attach="background" args={["#8f8578"]} />
        <Lightformer form="rect" intensity={3} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} />
        <Lightformer form="rect" intensity={1.6} position={[5, 2, 3]} rotation-y={-Math.PI / 2} scale={[6, 4, 1]} color="#fff0dc" />
        <Lightformer form="rect" intensity={1.1} position={[-5, 2, -2]} rotation-y={Math.PI / 2} scale={[6, 4, 1]} />
      </Environment>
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

  // serbest kamera: mod / görünüm değişince yeniden kadrajla
  useEffect(() => {
    if (mode === "foto") return;
    const camera = get().camera as THREE.PerspectiveCamera;
    const { room, scanSize } = useStudio.getState();
    const span =
      mode === "olcu" ? Math.max(room.width, room.depth) : scanSize ? Math.max(scanSize[0], scanSize[2]) : 5;
    const h = mode === "olcu" ? room.height : scanSize ? scanSize[1] : 2.6;
    camera.rotation.order = "XYZ";
    camera.fov = 42;
    if (view === "ust") camera.position.set(0, span * 1.75 + h, 0.01);
    else camera.position.set(span * 0.82, h * 0.9 + span * 0.32, span * 1.28);
    camera.updateProjectionMatrix();
    if (controls) {
      controls.target.set(0, view === "ust" ? 0 : h * 0.34, 0);
      controls.update();
    } else {
      camera.lookAt(0, h * 0.34, 0);
    }
  }, [mode, view, nonce, get, controls]);

  // fotoğraf modu: sabit kamera, fotoğrafın perspektifine göre ayarlanır
  useEffect(() => {
    if (mode !== "foto") return;
    const camera = get().camera as THREE.PerspectiveCamera;
    camera.position.set(0, photo.camHeight, 0);
    camera.rotation.order = "YXZ";
    camera.rotation.set(THREE.MathUtils.degToRad(photo.pitch), 0, 0);
    camera.fov = photo.fov;
    camera.updateProjectionMatrix();
  }, [mode, photo.camHeight, photo.pitch, photo.fov, get]);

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
    ctx.fillStyle = variant === "accent" ? "#e4571b" : "rgba(30,21,17,0.86)";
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
    <sprite position={position} scale={[size * aspect, size, 1]} renderOrder={onTop ? 20 : 5}>
      <spriteMaterial map={texture} sizeAttenuation={false} depthTest={!onTop} depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

function ParamRoom() {
  const room = useStudio((s) => s.room);
  const { width: w, depth: d, height: h } = room;

  const tex = useMemo(() => {
    const t = floorTexture(room.floor).clone();
    t.repeat.set(w / 2, d / 2);
    t.needsUpdate = true;
    return t;
  }, [room.floor, w, d]);
  useEffect(() => () => tex.dispose(), [tex]);

  // içe bakan duvarlar: kameraya yakın olanlar kendiliğinden görünmez olur
  const walls: { key: string; pos: [number, number, number]; rot: number; len: number }[] = [
    { key: "arka", pos: [0, 0, -d / 2], rot: 0, len: w },
    { key: "on", pos: [0, 0, d / 2], rot: Math.PI, len: w },
    { key: "sol", pos: [-w / 2, 0, 0], rot: Math.PI / 2, len: d },
    { key: "sag", pos: [w / 2, 0, 0], rot: -Math.PI / 2, len: d },
  ];
  const fmt = (v: number) => `${v.toFixed(2).replace(".", ",")} m`;

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial map={tex} roughness={room.floor === "mermer" ? 0.25 : 0.7} />
      </mesh>
      {walls.map((wl) => (
        <group key={wl.key} position={wl.pos} rotation-y={wl.rot}>
          <mesh position={[0, h / 2, 0]} receiveShadow>
            <planeGeometry args={[wl.len, h]} />
            <meshStandardMaterial color={room.wall} roughness={0.95} />
          </mesh>
          <mesh position={[0, 0.045, 0.006]}>
            <planeGeometry args={[wl.len, 0.09]} />
            <meshStandardMaterial color="#f8f5ef" roughness={0.6} />
          </mesh>
        </group>
      ))}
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
  // 50 cm'lik kareler: zemini fotoğrafa hizalamak için kılavuz
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.strokeStyle = "#e4571b";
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
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.003, -7.5]}>
          <planeGeometry args={[16, 16]} />
          <meshBasicMaterial map={tex} transparent opacity={0.75} depthWrite={false} toneMapped={false} />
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
    e.stopPropagation();
    const st = useStudio.getState();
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
    const [x, z] = constrain(st.mode, st.room, product, hit.x + drag.current.dx, hit.z + drag.current.dz, item.rot);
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
      position={[item.x, 0, item.z]}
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
            <mesh rotation-x={-Math.PI / 2}>
              <planeGeometry args={[w + 0.14, d + 0.14]} />
              <meshBasicMaterial color="#e4571b" transparent opacity={0.13} depthWrite={false} />
            </mesh>
            {(
              [
                [0, (d + 0.14) / 2, w + 0.14 + b, b],
                [0, -(d + 0.14) / 2, w + 0.14 + b, b],
                [(w + 0.14) / 2, 0, b, d + 0.14],
                [-(w + 0.14) / 2, 0, b, d + 0.14],
              ] as const
            ).map(([x, z, sx, sz], i) => (
              <mesh key={i} rotation-x={-Math.PI / 2} position={[x, 0.001, z]}>
                <planeGeometry args={[sx, sz]} />
                <meshBasicMaterial color="#e4571b" depthWrite={false} />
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
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
      camera={{ fov: 42, near: 0.05, far: 90, position: [3.6, 3.6, 5.6] }}
      onCreated={({ gl }) => {
        canvasEl = gl.domElement;
      }}
      onPointerMissed={() => useStudio.getState().select(null)}
      style={{ touchAction: "none" }}
    >
      {!isPhoto && <color attach="background" args={["#e9e0d2"]} />}
      <Lights />
      <CameraRig />
      {mode === "olcu" && <ParamRoom />}
      {mode === "tarama" && <ScanStage />}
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
      {!isPhoto && (
        <OrbitControls
          makeDefault
          enabled={!dragging}
          enableDamping
          dampingFactor={0.09}
          minDistance={1.2}
          maxDistance={20}
          maxPolarAngle={Math.PI / 2 - 0.03}
        />
      )}
    </Canvas>
  );
}
