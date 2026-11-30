/**
 * public/models/*.glb dosyalarını üretir.
 *   npm run models            → GLB üret
 *   npm run models -- --preview <klasör>  → ayrıca PNG önizleme yaz
 *
 * src/lib/furniture/builders.ts dosyasını esbuild ile paketler ve başsız
 * Chromium içinde çalıştırır (dokular <canvas> ile üretildiği için).
 */
const path = require("path");
const fs = require("fs");
const esbuild = require("esbuild");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");

(async () => {
  const previewIdx = process.argv.indexOf("--preview");
  const previewDir = previewIdx > -1 ? process.argv[previewIdx + 1] : null;

  const bundle = await esbuild.build({
    entryPoints: [path.join(__dirname, "export-entry.ts")],
    bundle: true,
    format: "iife",
    write: false,
    platform: "browser",
    target: "es2020",
    logLevel: "warning",
  });
  const code = bundle.outputFiles[0].text;

  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  page.on("console", (m) => m.type() === "error" && console.error("[page]", m.text()));
  page.on("pageerror", (e) => console.error("[pageerror]", e));
  await page.setContent(
    '<html><body style="margin:0"><canvas id="c" width="900" height="900"></canvas></body></html>',
  );
  await page.addScriptTag({ content: code });

  // fotoğraf dokularını sayfaya veri adresi olarak aktar
  const texDir = path.join(root, "public/textures");
  const urls = {};
  for (const f of fs.readdirSync(texDir)) {
    if (!/\.jpe?g$/i.test(f) || f.startsWith("floor_")) continue;
    urls[f.replace(/\.jpe?g$/i, "")] = "data:image/jpeg;base64," + fs.readFileSync(path.join(texDir, f)).toString("base64");
  }
  await page.evaluate((u) => window.velora.loadTextures(u), urls);

  const onlyIdx = process.argv.indexOf("--only");
  const only = onlyIdx > -1 ? process.argv[onlyIdx + 1].split(",") : null;
  const slugs = (await page.evaluate(() => window.velora.slugs)).filter((s) => !only || only.includes(s));
  fs.mkdirSync(path.join(root, "public/models"), { recursive: true });
  for (const slug of slugs) {
    const b64 = await page.evaluate((s) => window.velora.exportOne(s), slug);
    const buf = Buffer.from(b64, "base64");
    fs.writeFileSync(path.join(root, "public/models", `${slug}.glb`), buf);
    console.log(`${slug}.glb  ${(buf.length / 1024).toFixed(0)} KB`);
    if (previewDir) {
      fs.mkdirSync(previewDir, { recursive: true });
      await page.evaluate((s) => window.velora.preview(s, document.getElementById("c")), slug);
      await page.locator("#c").screenshot({ path: path.join(previewDir, `${slug}.png`) });
    }
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
