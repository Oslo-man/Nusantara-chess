#!/usr/bin/env node
// Daftar bot kini satu sumber: shared/bot-roster.json (dibaca React langsung; server memakai salinan hasil
// server/scripts/sync-shared di server/lib/). Tes ini memastikan sumber itu valid dan salinan server tidak tertinggal.
// ERROR (exit 1): id ganda, Elo tidak valid, atau salinan server berbeda/tidak ada. PERINGATAN (exit 0): berkas mesin/gambar tidak ada.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const exists = (p) => fs.existsSync(path.join(ROOT, p));

const errors = [];
const warnings = [];

const source = JSON.parse(read("shared/bot-roster.json"));
const bots = source.bots;
if (!Array.isArray(bots) || bots.length === 0) {
  console.log("  ERROR: shared/bot-roster.json tidak punya daftar `bots`.");
  process.exit(1);
}

const seen = new Set();
for (const b of bots) {
  if (!b.id || !/^\w+$/.test(b.id)) errors.push(`id tidak valid: ${JSON.stringify(b.id)}`);
  if (seen.has(b.id)) errors.push(`id ganda: "${b.id}"`);
  seen.add(b.id);
  if (!b.name) errors.push(`bot "${b.id}" tanpa name`);
  if (!Number.isInteger(b.elo) || b.elo < 100 || b.elo > 3500) errors.push(`Elo "${b.id}" tidak valid: ${b.elo}`);
  // berkas mesin: <id>.js, kecuali fahri (fahriengine.js)
  const engine = b.id === "fahri" ? "fahriengine" : b.id;
  if (!exists(`public/vendor/chess-engines/${engine}.js`)) warnings.push(`berkas mesin tidak ada: public/vendor/chess-engines/${engine}.js`);
  const img = b.image || b.id;
  if (!exists(`public/images/${img}.svg`)) warnings.push(`gambar "${b.id}" tidak ada di repo: public/images/${img}.svg`);
}

// salinan server (dihasilkan `npm run build:node` / postinstall server)
if (!exists("server/lib/bot-roster.json")) {
  errors.push("server/lib/bot-roster.json tidak ada: jalankan `npm run build:node` (sync-shared).");
} else if (read("server/lib/bot-roster.json") !== read("shared/bot-roster.json")) {
  errors.push("server/lib/bot-roster.json berbeda dari shared/bot-roster.json: jalankan `npm run build:node` (sync-shared).");
}

console.log(`[bot-roster-sync] ${bots.length} bot diperiksa: ${bots.map((b) => b.id).sort().join(", ")}`);
for (const w of warnings) console.log("  PERINGATAN: " + w);
for (const e of errors) console.log("  ERROR: " + e);
if (errors.length) {
  console.log(`[bot-roster-sync] GAGAL (${errors.length} error)`);
  process.exit(1);
}
console.log(`[bot-roster-sync] OK${warnings.length ? ` (${warnings.length} peringatan)` : ""}`);
