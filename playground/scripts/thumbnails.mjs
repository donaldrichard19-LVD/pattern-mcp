#!/usr/bin/env node
// Captures light/dark thumbnails (and og image/video for public prototypes).
//
//   npm run thumbnails                      all prototypes
//   npm run thumbnails -- flow-field        one (or several: a b c)
//   npm run thumbnails -- --missing         only those without a thumbnail
//   npm run thumbnails -- --og              also capture og image + video for public prototypes
//   npm run thumbnails -- --no-build        reuse an existing .next build
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve(import.meta.dirname, "..");
const protoDir = path.join(root, "app", "prototypes");
const thumbDir = path.join(root, "public", "thumbnails");
const ogDir = path.join(root, "public", "og");
const port = Number(process.env.THUMB_PORT ?? 3917);
const base = `http://localhost:${port}`;
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const requested = args.filter((a) => !a.startsWith("--"));

function readAll() {
  return fs
    .readdirSync(protoDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.name))
    .map((d) => {
      try {
        const meta = JSON.parse(fs.readFileSync(path.join(protoDir, d.name, "metadata.json"), "utf8"));
        return { slug: d.name, public: meta.public === true };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

const all = readAll();
for (const r of requested) {
  if (!all.some((p) => p.slug === r)) {
    console.error(`Unknown prototype: ${r}`);
    process.exit(1);
  }
}
let targets = requested.length ? all.filter((p) => requested.includes(p.slug)) : all;
if (flags.has("--missing")) {
  targets = targets.filter(
    (p) =>
      !fs.existsSync(path.join(thumbDir, `${p.slug}.light.jpg`)) ||
      !fs.existsSync(path.join(thumbDir, `${p.slug}.dark.jpg`)),
  );
}
const wantOg = flags.has("--og");
if (!targets.length) {
  console.log("Nothing to capture.");
  process.exit(0);
}

// The site is password-gated in production, so run it with a throwaway password and sign in.
const password = crypto.randomBytes(12).toString("hex");
const token = crypto.createHash("sha256").update(`playground:${password}`).digest("hex");
const env = { ...process.env, SITE_PASSWORD: password, NODE_ENV: "production" };

if (!flags.has("--no-build")) {
  console.log("Building…");
  const build = spawnSync(process.execPath, [nextBin, "build"], { cwd: root, env, stdio: "inherit" });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

console.log(`Starting server on :${port}…`);
const server = spawn(process.execPath, [nextBin, "start", "-p", String(port)], { cwd: root, env, stdio: "ignore" });
const stop = () => server.kill("SIGTERM");
process.on("exit", stop);
process.on("SIGINT", () => process.exit(130));

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`${base}/login`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Server did not start");
}

async function newContext(browser, scheme, opts = {}) {
  const context = await browser.newContext({ colorScheme: scheme, deviceScaleFactor: 1, ...opts });
  await context.addCookies([{ name: "playground_auth", value: token, url: base }]);
  await context.addInitScript((t) => localStorage.setItem("theme", t), scheme);
  return context;
}

async function settle(page) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

let failed = false;
try {
  await waitForServer();
  fs.mkdirSync(thumbDir, { recursive: true });
  const browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {},
  );

  for (const { slug, public: isPublic } of targets) {
    try {
      for (const scheme of ["light", "dark"]) {
        const context = await newContext(browser, scheme, { viewport: { width: 1000, height: 625 } });
        const page = await context.newPage();
        await page.goto(`${base}/prototypes/${slug}`);
        await settle(page);
        await page.screenshot({
          path: path.join(thumbDir, `${slug}.${scheme}.jpg`),
          type: "jpeg",
          quality: 72,
        });
        await context.close();
      }
      console.log(`✓ ${slug}`);

      if (wantOg && isPublic) {
        fs.mkdirSync(ogDir, { recursive: true });
        // Video = screenshots stitched by system ffmpeg (Playwright's own recorder needs a matching ffmpeg build).
        const framesDir = path.join(ogDir, `.tmp-${slug}`);
        fs.mkdirSync(framesDir, { recursive: true });
        const size = { width: 1200, height: 630 };
        const context = await newContext(browser, "dark", { viewport: size });
        const page = await context.newPage();
        await page.goto(`${base}/p/${slug}`);
        await settle(page);
        await page.screenshot({ path: path.join(ogDir, `${slug}.png`), type: "png" });
        for (let i = 0; i < 60; i++) {
          await page.screenshot({ path: path.join(framesDir, `f${String(i).padStart(3, "0")}.jpg`), type: "jpeg", quality: 85 });
          await page.waitForTimeout(50);
        }
        await context.close();
        const mp4 = path.join(ogDir, `${slug}.mp4`);
        const ff = spawnSync(
          "ffmpeg",
          ["-y", "-framerate", "15", "-i", path.join(framesDir, "f%03d.jpg"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4],
          { stdio: "ignore" },
        );
        fs.rmSync(framesDir, { recursive: true, force: true });
        if (ff.status !== 0) throw new Error("ffmpeg is required to produce the og:video mp4");
        console.log(`✓ ${slug} (og image + video)`);
      }
    } catch (err) {
      failed = true;
      console.error(`✗ ${slug}: ${err.message}`);
    }
  }
  await browser.close();
} catch (err) {
  failed = true;
  console.error(err.message);
} finally {
  stop();
}
process.exit(failed ? 1 : 0);
