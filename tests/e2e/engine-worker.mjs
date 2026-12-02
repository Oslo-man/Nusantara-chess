#!/usr/bin/env node
// Uji EngineClient terhadap Web Worker mesin ASLI (public/vendor/chess-engines/*.js) di browser:
// "go" -> "position" -> sinkron langkah pemain -> "search" -> balasan harus langkah legal.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startStaticServer } from "./static-server.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { build } = require("esbuild");

const bundle = await build({
  entryPoints: [path.join(ROOT, "src/app/lib/engine/engine-client.ts")],
  bundle: true, format: "iife", globalName: "__EC", write: false, logLevel: "silent"
});
const { server, port } = await startStaticServer(path.join(ROOT, "dist"));
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto("http://localhost:" + port + "/"); // origin yang sama untuk Worker
await page.addScriptTag({ path: path.join(ROOT, "shared/chess-rules.js") }); // hasil `build:node` (UMD)
await page.addScriptTag({ content: bundle.outputFiles[0].text });

const ENGINES = ["adit", "udin", "dimas", "agus", "asep", "josep", "ilham", "fahriengine"];
let failed = 0;
for (const name of ENGINES) {
  const t0 = Date.now();
  const res = await page.evaluate(async (file) => {
    const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    const G = window.NusantaraChess.ChessGame;
    const client = new window.__EC.EngineClient(file);
    const infos = [];
    client.onInfo((t) => infos.push(t));
    const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error("timeout " + ms + "ms")), ms));
    try {
      client.newGame();
      client.setPosition(START);
      client.applyMove("e2e4"); // pemain putih main e4 di papan sebenarnya
      const uci = await Promise.race([client.search(300), timeout(25000)]);
      const g = G.fromFEN(START);
      const mv = g.legalMovesFor(52).find((m) => m.to === 36); // e2->e4
      const after = g.clone(); after.applyMove(mv);
      const files = "abcdefgh";
      const m = /^([a-h])([1-8])([a-h])([1-8])([qrbn])?$/.exec(uci);
      if (!m) return { ok: false, why: "bukan UCI: " + uci };
      const from = (8 - +m[2]) * 8 + files.indexOf(m[1]);
      const to = (8 - +m[4]) * 8 + files.indexOf(m[3]);
      const legal = after.legalMovesFor(from).some((x) => x.to === to);
      return { ok: legal, why: legal ? "" : "ilegal: " + uci, uci, infos: infos.length };
    } catch (e) { return { ok: false, why: String(e.message || e) }; }
    finally { client.terminate(); }
  }, "/vendor/chess-engines/" + name + ".js");
  if (res.ok) console.log("  PASS " + name + " -> " + res.uci + " (" + (Date.now() - t0) + " ms, info: " + res.infos + ")");
  else { failed++; console.log("  FAIL " + name + " -> " + res.why); }
}
await browser.close(); server.close();
console.log(failed ? "\n" + failed + " GAGAL" : "\nSemua mesin sesuai protokol");
process.exit(failed ? 1 : 0);
