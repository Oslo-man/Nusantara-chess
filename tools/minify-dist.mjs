#!/usr/bin/env node
// Pemeriksaan pasca-build untuk dist/ (dipakai `build:vercel`; nama berkas dipertahankan agar skrip lama tetap jalan).
// Seluruh kode aplikasi kini satu bundel (dist/app/main.js) yang di-minify esbuild saat `--production`, jadi tidak ada
// lagi skrip terpisah yang perlu di-minify atau diberi penjaga domain tambahan. Yang tersisa: memastikan sourcemap
// dan komentar sumber tidak bocor ke dist/. Penjaga domain: src/app/guard/boot-lock.ts + src/app/guard/host.ts.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveAntiClone } from "./anti-clone-hosts.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const rel = (p) => path.relative(DIST, p).split(path.sep).join("/");

if (process.env.MINIFY === "0") {
  console.log("[minify] DILEWATI (MINIFY=0) - dist/ berisi kode yang dapat dibaca!");
  process.exit(0);
}
if (!fs.existsSync(DIST)) { console.error("[minify] dist/ tidak ada - jalankan build dulu."); process.exit(1); }

function walk(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, ext, out);
    else if (e.name.endsWith(ext)) out.push(full);
  }
  return out;
}

const leaks = [];
for (const f of walk(path.join(DIST, "app"), ".js")) {
  const code = fs.readFileSync(f, "utf8");
  if (/sourceMappingURL=/.test(code)) leaks.push(rel(f) + " (sourceMappingURL)");
  if (/\/\*[\s\S]{0,200}={6,}/.test(code) || /^\s*\/\/ .*[A-Za-z]{4,}/m.test(code)) leaks.push(rel(f) + " (komentar sumber)");
}
const maps = walk(DIST, ".map").map((f) => rel(f) + " (sourcemap)");
if (leaks.length || maps.length) {
  console.error("[minify] GAGAL: sumber masih terbaca di dist/:\n  " + [...leaks, ...maps].join("\n  "));
  process.exit(1);
}
const anti = resolveAntiClone(ROOT);
console.log("[minify] OK" + (anti.enabled ? `; penjaga domain di bundel untuk: ${anti.hosts.join(", ")}` : "; penjaga domain NONAKTIF (ANTI_CLONE=0)"));
