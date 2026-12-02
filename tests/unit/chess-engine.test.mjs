#!/usr/bin/env node
// Uji unit adaptor UCI/status permainan dan EngineClient (dengan Worker palsu). Butuh `npm run build:node`
// (menghasilkan shared/chess-rules.js yang dipakai sebagai aturan nyata).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const { build } = require("esbuild");
const { ChessGame } = require(path.join(ROOT, "shared/chess-rules.js"));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nc-unit-"));
async function load(rel, name) {
  const out = path.join(tmp, name + ".mjs");
  await build({ entryPoints: [path.join(ROOT, rel)], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent" });
  return import(pathToFileURL(out).href);
}
const uci = await load("src/app/lib/chess/uci.ts", "uci");
const eng = await load("src/app/lib/engine/engine-client.ts", "engine");

let failed = 0;
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(m + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); };
async function test(name, fn) {
  try { await fn(); console.log("  PASS " + name); } catch (e) { failed++; console.log("  FAIL " + name + " -> " + e.message); }
}
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

await test("squareName/squareIndex bolak-balik untuk 64 kotak", () => {
  for (let i = 0; i < 64; i++) eq(uci.squareIndex(uci.squareName(i)), i, "kotak " + i);
  eq(uci.squareName(0), "a8", "a8"); eq(uci.squareName(63), "h1", "h1"); eq(uci.squareIndex("z9"), -1, "tidak valid");
});

await test("findMoveByUci: legal ditemukan, ilegal/format salah null, moveToUci kembali sama", () => {
  const g = ChessGame.fromFEN(START);
  const m = uci.findMoveByUci(g, "e2e4");
  if (!m) throw new Error("e2e4 tidak ditemukan");
  eq(uci.moveToUci(m), "e2e4", "moveToUci");
  eq(uci.findMoveByUci(g, "e2e5"), null, "e2e5 ilegal");
  eq(uci.findMoveByUci(g, "e7e5"), null, "bukan giliran hitam");
  eq(uci.findMoveByUci(g, "xx"), null, "format salah");
});

await test("findMoveByUci: promosi harus menyebut bidak; rokade dan en passant ditemukan", () => {
  const p = ChessGame.fromFEN("8/P7/8/8/8/8/8/k6K w - - 0 1");
  eq(uci.findMoveByUci(p, "a7a8"), null, "promosi tanpa huruf");
  for (const c of "qrbn") if (!uci.findMoveByUci(p, "a7a8" + c)) throw new Error("promosi " + c + " hilang");
  eq(uci.moveToUci(uci.findMoveByUci(p, "a7a8n")), "a7a8n", "promosi kuda");
  const c = ChessGame.fromFEN("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  if (!uci.findMoveByUci(c, "e1g1") || !uci.findMoveByUci(c, "e1c1")) throw new Error("rokade hilang");
  const ep = ChessGame.fromFEN("rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3");
  const epm = uci.findMoveByUci(ep, "e5d6");
  if (!epm || !epm.enPassant) throw new Error("en passant hilang");
});

await test("gameStatus: skak mat, pat, materi tak cukup, permainan berjalan", () => {
  eq(uci.gameStatus(ChessGame.fromFEN("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3")), { over: true, reason: "checkmate", winner: "b" }, "mat");
  eq(uci.gameStatus(ChessGame.fromFEN("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")).reason, "stalemate", "pat");
  eq(uci.gameStatus(ChessGame.fromFEN("8/8/8/4k3/8/8/8/4K3 w - - 0 1")).reason, "dead-position", "K vs K");
  eq(uci.gameStatus(ChessGame.fromFEN(START)), { over: false }, "awal");
});

await test("repetitionCount mengabaikan penghitung langkah", () => {
  const a = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const b = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 4 3";
  eq(uci.repetitionCount([a, "x y z w", b], a), 2, "dua kali");
});

class FakeWorker {
  constructor() { this.sent = []; this.onmessage = null; this.terminated = false; }
  postMessage(d) { this.sent.push(d); }
  terminate() { this.terminated = true; }
  reply(d) { this.onmessage({ data: d }); }
}
const mk = () => { const w = new FakeWorker(); return { w, c: new eng.EngineClient("x.js", () => w) }; };

await test("EngineClient: urutan pesan masuk sesuai protokol", () => {
  const { w, c } = mk();
  c.newGame(); c.setPosition(START); c.applyMove("e2e4"); c.analyze(); c.search(250.4);
  eq(w.sent, ["go", "position " + START, "e2e4", "analyze", "search 250"], "pesan");
});

await test("EngineClient: search resolve dengan UCI; pv -> onInfo; langkah tanpa search -> onMove", async () => {
  const { w, c } = mk(); const info = [], moves = [];
  c.onInfo((t) => info.push(t)); c.onMove((m) => moves.push(m));
  const p = c.search(100);
  w.reply("pv Ply:3 Score:12"); w.reply("e7e5");
  eq(await p, "e7e5", "hasil search"); eq(info, ["Ply:3 Score:12"], "info");
  w.reply("g1f3"); eq(moves, ["g1f3"], "langkah tanpa search");
});

await test("EngineClient: 'message' menolak search aktif; tanpa search menjadi info", async () => {
  const { w, c } = mk(); const info = [];
  c.onInfo((t) => info.push(t));
  const p = c.search(100); w.reply("message FEN tidak valid");
  let err; try { await p; } catch (e) { err = e; }
  eq(err && err.kind, "engine", "jenis galat"); eq(err.message, "FEN tidak valid", "teks galat");
  w.reply("message halo"); eq(info, ["halo"], "info tanpa search");
});

await test("EngineClient: search baru menggantikan yang lama; terminate menolak yang tertunda dan memblokir pemakaian", async () => {
  const { w, c } = mk();
  const p1 = c.search(50); const p2 = c.search(50);
  let e1; try { await p1; } catch (e) { e1 = e; }
  eq(e1.kind, "superseded", "p1 digantikan");
  c.terminate();
  let e2; try { await p2; } catch (e) { e2 = e; }
  eq(e2.kind, "terminated", "p2 dihentikan"); eq(w.terminated, true, "worker dihentikan");
  let e3; try { c.setPosition(START); } catch (e) { e3 = e; }
  eq(e3.kind, "terminated", "kirim setelah terminate");
  let e4; try { await c.search(10); } catch (e) { e4 = e; }
  eq(e4.kind, "terminated", "search setelah terminate");
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? "\n" + failed + " GAGAL" : "\nSemua lulus");
process.exit(failed ? 1 : 0);
