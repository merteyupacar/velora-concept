"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { DenoiseMaterial, WebGLPathTracer } from "three-gpu-pathtracer";
import { useStudio } from "./store";

/** Işın izlemenin hedeflediği örnek sayısı; sonra işlem durur. */
export const PT_TARGET_SAMPLES = 300;

type Saved = { obj: THREE.Object3D; visible: boolean } | { mat: THREE.Material; side: THREE.Side };

/** Işın izleyiciyi, gürültü gidermeyi ve pozlamayı kurar; temizleme işleviyle döner. */
function createTracer(gl: THREE.WebGLRenderer) {
  const pt = new WebGLPathTracer(gl);
  pt.bounces = 6;
  pt.filterGlossyFactor = 0.6;
  pt.minSamples = 1;
  pt.renderDelay = 0;
  pt.fadeDuration = 400;
  pt.tiles.set(2, 2);
  pt.dynamicLowRes = true;
  pt.lowResScale = 0.25;
  // telefonlarda daha düşük çözünürlükte hesapla, daha hızlı netleşsin
  pt.renderScale = Math.min(1, 1400 / Math.max(gl.domElement.width, 1));

  // gürültü giderme: kenarları koruyan akıllı bulanıklaştırma; örnek arttıkça etkisi azalır
  const denoise = new FullScreenQuad(
    new DenoiseMaterial({ blending: THREE.NoBlending, premultipliedAlpha: gl.getContextAttributes()?.premultipliedAlpha ?? true }),
  );
  const dm = denoise.material as THREE.ShaderMaterial & { sigma: number; threshold: number; kSigma: number; opacity: number; map: THREE.Texture | null };
  pt.renderToCanvasCallback = (target, renderer, quad) => {
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    dm.map = target.texture;
    dm.opacity = (quad.material as THREE.ShaderMaterial & { opacity: number }).opacity;
    dm.sigma = 5;
    dm.kSigma = 1;
    dm.threshold = Math.max(0.03, 0.4 / Math.sqrt(Math.max(1, pt.samples)));
    denoise.render(renderer);
    renderer.autoClear = auto;
  };

  // kapalı odada ışık yalnızca pencere ve tavandan girer; pozlamayı biraz açarız
  const exposure = gl.toneMappingExposure;
  gl.toneMappingExposure = 1.45;

  return {
    pt,
    dispose() {
      gl.toneMappingExposure = exposure;
      denoise.dispose();
      denoise.material.dispose();
      pt.dispose();
    },
  };
}

/**
 * Fotoğraf kalitesi: sahneyi GPU'da ışın izleme (path tracing) ile çizer.
 * Işık duvarlardan seker, yumuşak gölgeler ve yansımalar fiziksel olarak hesaplanır.
 * Bu bileşen yalnızca etkinken bağlanır ve çizimi R3F'den devralır (useFrame önceliği 1).
 */
export function PathTracer() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as (THREE.EventDispatcher<{ change: object }> & object) | null;
  const items = useStudio((s) => s.items);
  const room = useStudio((s) => s.room);
  const view = useStudio((s) => s.view);
  const mode = useStudio((s) => s.mode);
  const ptRef = useRef<WebGLPathTracer | null>(null);
  const lastReport = useRef(0);

  // kurulum
  useEffect(() => {
    const t = createTracer(gl);
    ptRef.current = t.pt;
    return () => {
      t.dispose();
      ptRef.current = null;
      useStudio.getState().setRenderSamples(0);
    };
  }, [gl]);

  // sahne değişince yeniden kur (mobilya eklendi/taşındı, oda değişti)
  useEffect(() => {
    const pt = ptRef.current;
    if (!pt) return;
    const saved: Saved[] = [];
    const inside = mode === "olcu" && view === "ic";
    let cancelled = false;
    // R3F'in bekleyen değişiklikleri uygulaması için bir kare bekle
    const raf = requestAnimationFrame(() => {
      if (cancelled) return;
      scene.updateMatrixWorld(true);
      scene.traverse((o) => {
        const u = o.userData as { ptHide?: boolean; ptWall?: boolean };
        const overlay = (o.layers.mask & 1) === 0; // yalnızca etiket katmanındaki nesneler
        if (u.ptHide || overlay || (o as THREE.Sprite).isSprite) {
          saved.push({ obj: o, visible: o.visible });
          o.visible = false;
        }
        if (u.ptWall && inside) {
          const m = (o as THREE.Mesh).material as THREE.Material;
          saved.push({ mat: m, side: m.side });
          m.side = THREE.DoubleSide;
        }
      });
      pt.setScene(scene, camera);
      lastReport.current = 0;
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      for (const s of saved) {
        if ("obj" in s) s.obj.visible = s.visible;
        else s.mat.side = s.side;
      }
    };
  }, [scene, camera, items, room, view, mode]);

  // kamera hareket edince baştan topla
  useEffect(() => {
    if (!controls) return;
    const onChange = () => {
      ptRef.current?.updateCamera();
      lastReport.current = 0;
      useStudio.getState().setRenderSamples(0);
    };
    controls.addEventListener("change", onChange);
    return () => controls.removeEventListener("change", onChange);
  }, [controls]);

  useFrame(() => {
    const pt = ptRef.current;
    if (!pt) return;
    // hedefe ulaşınca çizmeyi bırak; tuval son görüntüyü korur (preserveDrawingBuffer)
    if (pt.samples < PT_TARGET_SAMPLES) pt.renderSample();
    const n = Math.floor(pt.samples);
    if (n - lastReport.current >= 5 || (n >= PT_TARGET_SAMPLES && lastReport.current < PT_TARGET_SAMPLES)) {
      lastReport.current = n;
      useStudio.getState().setRenderSamples(n);
    }
  }, 1);

  return null;
}
