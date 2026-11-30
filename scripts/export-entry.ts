/* Tarayıcıda çalışır: modelleri kurar, GLB olarak dışa aktarır ve önizleme çizer. */
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { builders, type TexSet } from "../src/lib/furniture/builders";

const tex: TexSet = {};
async function loadTextures(urls: Record<string, string>) {
  await Promise.all(
    Object.entries(urls).map(async ([k, url]) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      tex[k] = img;
    }),
  );
}

function toBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

async function exportOne(slug: string) {
  const group = builders[slug](tex);
  const exporter = new GLTFExporter();
  const glb = (await exporter.parseAsync(group, { binary: true })) as ArrayBuffer;
  return toBase64(glb);
}

function preview(slug: string, canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(canvas.width, canvas.height, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe9dfd0);
  const group = builders[slug](tex);
  group.traverse((o) => {
    o.castShadow = true;
    o.receiveShadow = true;
  });
  scene.add(group);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20),
    new THREE.MeshStandardMaterial({ color: 0xd9cdbb, roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a58c, 1.1));
  const sun = new THREE.DirectionalLight(0xfff1dd, 2.6);
  sun.position.set(2.5, 4, 3.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -3;
  sun.shadow.camera.right = 3;
  sun.shadow.camera.top = 3;
  sun.shadow.camera.bottom = -3;
  scene.add(sun);
  const bb = new THREE.Box3().setFromObject(group);
  const size = bb.getSize(new THREE.Vector3());
  const center = bb.getCenter(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(32, canvas.width / canvas.height, 0.05, 50);
  const dist = Math.max(size.x, size.y, size.z) * 2.1;
  cam.position.set(center.x - dist * 0.55, center.y + dist * 0.25, center.z + dist * 0.85);
  cam.lookAt(center);
  renderer.render(scene, cam);
}

Object.assign(window as unknown as Record<string, unknown>, {
  velora: { slugs: Object.keys(builders), exportOne, preview, loadTextures },
});
