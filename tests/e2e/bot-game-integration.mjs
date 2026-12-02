#!/usr/bin/env node
// BotGameController terhadap Worker mesin ASLI + klien API ASLI (api-client.js) + mock server, di browser.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startStaticServer } from "./static-server.mjs";
import { installMockApi, makeUser } from "./mock-api.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { build } = require("esbuild");

const entry = `export { BotGameController } from "${path.join(ROOT, "src/app/lib/bot/bot-game.ts").replace(/\\/g, "/")}";
export { EngineClient } from "${path.join(ROOT, "src/app/lib/engine/engine-client.ts").replace(/\\/g, "/")}";`;
const bundle = await build({ stdin: { contents: entry, resolveDir: ROOT, loader: "ts" }, bundle: true, format: "iife", globalName: "__BG", write: false, logLevel: "silent" });

const { server, port } = await startStaticServer(path.join(ROOT, "dist"));
let failed = 0;
const browser = await chromium.launch();

async function test(name, character, color) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await installMockApi(ctx, { root: ROOT, loggedIn: true, user: makeUser(), calls: [] });
  await ctx.route(/unpkg\.com|cdnjs|googleapis|gstatic/, (r) => r.abort());
  await ctx.addInitScript(() => localStorage.setItem("nusantara_session_token", "tok"));
  const page = await ctx.newPage();
  await page.goto("http://localhost:" + port + "/bot");
  await page.waitForFunction(() => window.NusantaraChess && window.NusantaraChess.api, null, { timeout: 15000 });
  await page.addScriptTag({ path: path.join(ROOT, "shared/chess-rules.js") }); // /bot (legacy) memakai garbochess, bukan ChessGame
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  try {
    const res = await page.evaluate(async ({ character, color }) => {
      const NC = window.NusantaraChess;
      const c = new window.__BG.BotGameController({
        api: NC.api, ChessGame: NC.ChessGame, searchMs: () => 300,
        createEngine: (f) => new window.__BG.EngineClient("/" + f)
      });
      const waitFor = (pred, ms = 25000) => new Promise((resolve, reject) => {
        const t0 = Date.now();
        const iv = setInterval(() => { if (pred(c.getState())) { clearInterval(iv); resolve(); } else if (Date.now() - t0 > ms) { clearInterval(iv); reject(new Error("timeout; state=" + JSON.stringify({ s: c.getState().status, m: c.getState().moves.map((x) => x.uci), b: c.getState().serverBusy, t: c.getState().thinking, e: c.getState().error }))); } }, 30);
      });
      const idx = (n) => (8 - +n[1]) * 8 + (n.charCodeAt(0) - 97);
      c.newGame({ character, playerColor: color, mode: "friendly", level: 3 });
      if (color === "b") await waitFor((s) => s.moves.length === 1 && !s.serverBusy && !s.thinking);
      else await waitFor((s) => s.status === "playing");
      const first = color === "w" ? ["e2", "e4"] : null;
      if (first) {
        if (!c.playerMove({ from: idx(first[0]), to: idx(first[1]) })) throw new Error("langkah pertama ditolak");
        await waitFor((s) => s.moves.length === 2 && !s.serverBusy && !s.thinking);
      }
      // langkah kedua pemain: ambil langkah legal apa pun
      const live = () => c.getState().positions[c.getState().positions.length - 1];
      let mv = null;
      for (let i = 0; i < 64 && !mv; i++) { const p = live().board[i]; if (p && p.color === color) { const l = live().legalMovesFor(i); if (l.length) mv = l[0]; } }
      const before = c.getState().moves.length;
      if (!c.playerMove({ from: mv.from, to: mv.to, promotion: mv.promotion })) throw new Error("langkah kedua ditolak");
      await waitFor((s) => s.moves.length === before + 2 && !s.serverBusy && !s.thinking);
      const s = c.getState();
      c.dispose();
      return { moves: s.moves.map((m) => m.by + ":" + m.san), error: s.error, status: s.status };
    }, { character, color });
    if (res.error) throw new Error("galat: " + res.error);
    console.log("  PASS " + name + " -> " + res.moves.join(" "));
  } catch (e) { failed++; console.log("  FAIL " + name + " -> " + String(e.message).slice(0, 300)); }
  await ctx.close();
}

await test("putih vs adit: e4, balasan mesin, langkah kedua, balasan mesin (server mock menerima semua)", "adit", "w");
await test("hitam vs udin: mesin membuka, pemain membalas, mesin menjawab", "udin", "b");
await test("putih vs dimas", "dimas", "w");
await test("putih vs asep", "asep", "w");

await browser.close(); server.close();
console.log(failed ? "\n" + failed + " GAGAL" : "\nSemua lulus");
process.exit(failed ? 1 : 0);
