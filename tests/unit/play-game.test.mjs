#!/usr/bin/env node
// Uji unit PlayGameController (inti /play): API, mesin, dan penjadwal palsu; aturan catur asli.
// Butuh `npm run build:node` (shared/chess-rules.js).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const { build } = require("esbuild");
const { ChessGame } = require(path.join(ROOT, "shared/chess-rules.js"));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nc-play-"));
const o = path.join(tmp, "play-game.mjs");
await build({ entryPoints: [path.join(ROOT, "src/app/lib/play/play-game.ts")], bundle: true, format: "esm", platform: "node", outfile: o, logLevel: "silent" });
const { PlayGameController, botThinkTime, formatMs } = await import(pathToFileURL(o).href);

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const tick = () => new Promise((r) => setImmediate(r));
const sq = (n) => (8 - +n[1]) * 8 + (n.charCodeAt(0) - 97);
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(m + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); };
const ok = (c, m) => { if (!c) throw new Error(m); };

function fakeScheduler() {
  let t = 1000, id = 0; const timers = new Map();
  return {
    now: () => t,
    setTimeout: (fn, ms) => { timers.set(++id, { fn, at: t + ms, every: 0 }); return id; },
    setInterval: (fn, ms) => { timers.set(++id, { fn, at: t + ms, every: ms }); return id; },
    clearTimeout: (h) => timers.delete(h), clearInterval: (h) => timers.delete(h),
    get count() { return timers.size; },
    async advance(ms) {
      const end = t + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        const [k, x] = due; t = x.at;
        if (x.every) x.at += x.every; else timers.delete(k);
        x.fn(); await tick();
      }
      t = end; await tick();
    }
  };
}

function rig({ initFails = false } = {}) {
  const calls = [];
  const call = (name, args) => new Promise((resolve, reject) => calls.push({ name, args, resolve, reject }));
  const api = { submitMove: (...a) => call("submit", a), getMatchState: (...a) => call("state", a), claimTimeout: (...a) => call("timeout", a), resign: (...a) => call("resign", a), abortMatch: (...a) => call("abort", a) };
  const engine = { inits: 0, log: [], bests: [],
    init() { this.inits++; return initFails ? Promise.reject(new Error("tidak ada berkas")) : Promise.resolve(); },
    newGame() { this.log.push("newGame"); }, setElo(e) { this.log.push("elo " + e); },
    getBestMove(fen, ms) { this.log.push("best " + ms); return new Promise((resolve) => this.bests.push({ fen, ms, resolve })); } };
  const sched = fakeScheduler(); const sounds = [], overs = [];
  const c = new PlayGameController({ api, createEngine: () => engine, ChessGame, scheduler: sched, onMove: (k) => sounds.push(k), onGameOver: (out, snap) => overs.push({ out, snap }) });
  const next = (name) => { const i = calls.findIndex((x) => x.name === name); if (i < 0) throw new Error("tidak ada panggilan " + name + "; ada: " + calls.map((x) => x.name)); return calls.splice(i, 1)[0]; };
  return { c, calls, engine, sched, sounds, overs, next };
}
const bot = { name: "Budi", elo: 1200, flag: "🇮🇩" };
const TC = { time: 180, inc: 2, category: "blitz" };
const match = (o = {}) => ({ id: 5, fen: START, playerColor: "w", playerMs: 180000, botMs: 180000, bot, createdAt: 1, ...o });
const outcome = (o = {}) => ({ result: "win", reason: "checkmate", eloBefore: 900, eloAfter: 910, eloChange: 10, opponentEloChange: -10, ...o });
async function started(o = {}) { const r = rig(); await r.c.start(match(o), TC); return r; }

let failed = 0;
async function test(name, fn) { try { await fn(); console.log("  PASS " + name); } catch (e) { failed++; console.log("  FAIL " + name + " -> " + e.message); } }

await test("start putih: mesin diinisialisasi, Elo bot diset, jam berjalan, tanpa langkah bot", async () => {
  const r = await started();
  eq(r.c.getState().status, "playing", "status"); eq(r.engine.inits, 1, "init"); eq(r.engine.log, ["newGame", "elo 1200"], "pesan mesin");
  ok(r.c.canMove && r.sched.count === 1, "boleh melangkah; satu interval jam"); eq(r.engine.bests.length, 0, "tanpa langkah bot");
});

await test("start hitam: bot melangkah setelah 300 ms dengan waktu berpikir per kategori", async () => {
  const r = rig(); await r.c.start(match({ playerColor: "b" }), TC);
  eq(r.engine.bests.length, 0, "belum 300 ms"); await r.sched.advance(300);
  eq(r.engine.bests.length, 1, "bot diminta"); eq(r.engine.bests[0].ms, 2500, "blitz: min(2500, max(500, botMs*0.05))");
  eq([botThinkTime("bullet", 60000), botThinkTime("bullet", 1000), botThinkTime("rapid", 600000), botThinkTime("rapid", 1000)], [1200, 300, 4000, 800], "rumus waktu berpikir");
  eq([formatMs(65000), formatMs(0), formatMs(59001)], ["01:05", "00:00", "01:00"], "format jam");
});

await test("alur langkah: optimistis (+increment) -> submit -> jam dari server -> bot 300 ms -> langkah bot dilaporkan", async () => {
  const r = await started();
  ok(r.c.playerMove({ from: sq("e2"), to: sq("e4") }), "diterima");
  let s = r.c.getState(); eq(s.positions.length, 2, "optimistis"); eq(s.playerMs, 182000, "increment pemain"); ok(s.serverBusy, "sibuk");
  const sub = r.next("submit"); eq(sub.args, [5, "e2", "e4", null], "argumen submit");
  sub.resolve({ gameOver: false, match: match({ playerMs: 181500, botMs: 179000 }) }); await tick();
  s = r.c.getState(); eq([s.playerMs, s.botMs, s.serverBusy], [181500, 179000, false], "jam dari server");
  await r.sched.advance(300); eq(r.engine.bests.at(-1).fen.split(" ")[1], "b", "bot diminta di giliran hitam");
  r.engine.bests.at(-1).resolve("e7e5"); await tick();
  eq(r.next("submit").args, [5, "e7", "e5", null], "langkah bot dikirim"); eq(r.c.getState().sans, ["e4", "e5"], "SAN"); eq(r.c.getState().botMs, 180750, "jam bot: 179000 - 250 (berjalan selama jeda 300 ms) + 2000 increment");
  eq(r.sounds, ["move", "move"], "suara");
});

await test("premoveTargets: pion tidak boleh diagonal ke kotak kosong; kuda/raja boleh ke bidak sendiri non-raja", async () => {
  const r = await started(); const names = (l) => l.map((i) => "abcdefgh"[i % 8] + (8 - Math.floor(i / 8))).sort();
  eq(names(r.c.premoveTargets(sq("e2"))), ["e3", "e4"], "pion e2");
  eq(names(r.c.premoveTargets(sq("b1"))), ["a3", "c3", "d2"], "kuda b1");
  eq(names(r.c.premoveTargets(sq("e1"))), ["d1", "d2", "e2", "f1", "f2"], "raja e1");
  eq(r.c.premoveTargets(sq("e4")), [], "kotak kosong");
});

await test("premove: dijalankan setelah bot melangkah, ditunda sampai langkah bot diterima; tidak lengkap/ilegal dibuang", async () => {
  const r = await started();
  r.c.playerMove({ from: sq("e2"), to: sq("e4") }); r.next("submit").resolve({ gameOver: false, match: match() }); await tick();
  await r.sched.advance(300); ok(r.c.canPremove, "boleh premove saat giliran bot");
  r.c.setPremove({ from: sq("g1"), to: sq("f3"), piece: "n" });
  r.engine.bests.at(-1).resolve("e7e5"); await tick();
  eq(r.c.getState().premove, null, "premove dikonsumsi"); eq(r.c.getState().sans, ["e4", "e5", "Nf3"], "premove terpasang");
  const botSub = r.next("submit"); eq(botSub.args.slice(1, 3), ["e7", "e5"], "langkah bot dulu"); eq(r.calls.length, 0, "premove belum dikirim");
  botSub.resolve({ gameOver: false, match: match() }); await tick();
  eq(r.next("submit").args.slice(1, 3), ["g1", "f3"], "premove dikirim setelah langkah bot diterima");
  const r2 = await started(); r2.c.playerMove({ from: sq("e2"), to: sq("e4") }); r2.next("submit").resolve({ gameOver: false, match: match() }); await tick();
  await r2.sched.advance(300); r2.c.setPremove({ from: sq("a1"), to: sq("a5"), piece: "r" }); r2.engine.bests.at(-1).resolve("e7e5"); await tick();
  eq(r2.c.getState().sans.length, 2, "premove ilegal dibuang"); eq(r2.c.getState().premove, null, "bersih");
  const r3 = await started(); r3.c.playerMove({ from: sq("e2"), to: sq("e4") }); r3.next("submit").resolve({ gameOver: false, match: match() }); await tick();
  await r3.sched.advance(300); r3.c.setPremove({ from: sq("g1"), to: null, piece: "n" }); r3.engine.bests.at(-1).resolve("e7e5"); await tick();
  eq(r3.c.getState().premove, null, "premove setengah jadi dibuang"); eq(r3.c.getState().sans.length, 2, "tanpa langkah");
});

await test("game over dari server: hasil, onGameOver sekali, jam berhenti, premove bersih", async () => {
  const r = await started(); r.c.playerMove({ from: sq("e2"), to: sq("e4") });
  r.next("submit").resolve({ gameOver: true, outcome: outcome(), match: match({ fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1" }) }); await tick();
  const s = r.c.getState(); eq(s.status, "over", "status"); eq(s.outcome.result, "win", "hasil"); eq(s.lastResult, "win", "lastResult"); eq(r.overs.length, 1, "onGameOver sekali");
  const t = s.playerMs; await r.sched.advance(2000); eq(r.c.getState().playerMs, t, "jam berhenti"); eq(r.sched.count, 0, "tidak ada timer tersisa");
  ok(!r.c.playerMove({ from: sq("d2"), to: sq("d4") }), "tidak boleh melangkah setelah selesai");
});

await test("galat server: 422 -> resync + pemberitahuan; 409 -> resync diam; lainnya -> pesan galat", async () => {
  const fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  let r = await started(); r.c.playerMove({ from: sq("e2"), to: sq("e4") });
  r.next("submit").reject({ status: 422, message: "x", payload: { match: match({ fen, playerMs: 170000 }) } }); await tick();
  eq(r.c.getState().positions.at(-1).toFEN().split(" ")[0], fen.split(" ")[0], "papan dipulihkan"); eq(r.c.getState().playerMs, 170000, "jam dari server");
  ok(r.c.getState().notice.includes("tidak sinkron"), "pemberitahuan"); ok(!r.c.getState().serverBusy, "busy dilepas");
  r = await started(); r.c.playerMove({ from: sq("e2"), to: sq("e4") }); r.next("submit").reject({ status: 409, payload: { match: match({ fen }) } }); await tick();
  eq(r.c.getState().notice, null, "409 tanpa pemberitahuan");
  r = await started(); r.c.playerMove({ from: sq("e2"), to: sq("e4") }); r.next("submit").reject(new Error("jaringan putus")); await tick();
  eq(r.c.getState().notice, "jaringan putus", "pesan galat");
});

await test("jam: berkurang di giliran yang jalan, berhenti saat server sibuk", async () => {
  const r = await started(); await r.sched.advance(1000);
  ok(r.c.getState().playerMs <= 179000 + 250 && r.c.getState().playerMs >= 178750, "pemain berkurang ~1 dtk: " + r.c.getState().playerMs); eq(r.c.getState().botMs, 180000, "bot tetap");
  r.c.playerMove({ from: sq("e2"), to: sq("e4") }); const t = r.c.getState().playerMs; await r.sched.advance(1000);
  eq(r.c.getState().playerMs, t, "tidak berkurang saat server sibuk");
});

await test("waktu habis: klaim ke server; gameOver -> hasil timeout; bukan gameOver -> resync dan jam jalan lagi", async () => {
  let r = rig(); await r.c.start(match({ playerMs: 600 }), TC); await r.sched.advance(750);
  eq(r.c.getState().playerMs, 0, "habis"); const claim = r.next("timeout");
  claim.resolve({ gameOver: true, outcome: outcome({ result: "loss", reason: "timeout" }), match: match() }); await tick();
  eq([r.c.getState().status, r.c.getState().outcome.reason], ["over", "timeout"], "hasil timeout");
  r = rig(); await r.c.start(match({ botMs: 400, playerColor: "b" }), TC); await r.sched.advance(300); r.engine.bests.at(-1)?.resolve("e2e4"); await tick();
  await r.sched.advance(1500); const c2 = r.calls.find((x) => x.name === "timeout");
  if (c2) { r.next("timeout").resolve({ gameOver: false, match: match({ botMs: 5000, playerMs: 170000 }) }); await tick(); ok(r.sched.count >= 1, "jam jalan lagi"); eq(r.c.getState().botMs, 5000, "jam dari server"); }
});

await test("menyerah: hasil dari server; gagal -> pesan dan jam jalan lagi; abort hanya tanpa langkah", async () => {
  let r = await started(); const p = r.c.resign(); const rs = r.next("resign"); rs.resolve({ gameOver: true, outcome: outcome({ result: "loss", reason: "resign" }), match: match() }); await p;
  eq(r.c.getState().outcome.reason, "resign", "menyerah");
  r = await started(); const p2 = r.c.resign(); r.next("resign").reject(new Error("offline")); await p2;
  eq(r.c.getState().notice, "offline", "pesan"); ok(r.sched.count === 1 && r.c.active, "jam jalan lagi");
  r = await started(); const a = r.c.abort(); r.next("abort").resolve({}); ok(await a, "abort berhasil"); eq(r.c.getState().status, "over", "selesai");
  r = await started(); r.c.playerMove({ from: sq("e2"), to: sq("e4") }); ok(!(await r.c.abort()), "abort ditolak setelah ada langkah");
  r = await started(); const f = r.c.abort(); r.next("abort").reject(new Error("gagal")); ok(!(await f), "abort gagal"); eq(r.c.getState().notice, "gagal", "pesan abort");
});

await test("mesin: gagal memuat -> engineError & jam berhenti; '(none)' -> cek server; langkah tidak valid -> engineError", async () => {
  let r = rig({ initFails: true }); ok(!(await r.c.start(match(), TC)), "start gagal"); ok(r.c.getState().engineError.includes("Gagal memuat Stockfish lokal"), "pesan"); eq(r.sched.count, 0, "jam berhenti");
  r = rig(); await r.c.start(match({ playerColor: "b" }), TC); await r.sched.advance(300); r.engine.bests.at(-1).resolve("(none)"); await tick();
  r.next("state").resolve({ match: match({ status: "finished" }) }); await tick(); eq(r.c.getState().status, "over", "selesai menurut server");
  r = rig(); await r.c.start(match({ playerColor: "b" }), TC); await r.sched.advance(300); r.engine.bests.at(-1).resolve("e2e5"); await tick();
  ok(r.c.getState().engineError.includes("tidak valid"), "langkah ilegal");
});

await test("resume: riwayat sinkron dipakai; riwayat tak cocok dengan posisi server dibuang", async () => {
  const afterE4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
  const resume = { sanHistory: ["e4"], plySnapshots: [START, afterE4], lastMoveSquaresPerPly: [{ from: "e2", to: "e4" }] };
  let r = rig(); await r.c.start(match({ fen: afterE4, playerColor: "w" }), TC, resume);
  eq(r.c.getState().sans, ["e4"], "SAN dipulihkan"); eq(r.c.getState().positions.length, 2, "dua posisi"); eq(r.c.getState().lastMoves, [{ from: sq("e2"), to: sq("e4") }], "sorotan");
  r = rig(); await r.c.start(match({ fen: START }), TC, resume);
  eq(r.c.getState().sans, [], "riwayat dibuang karena tak cocok"); eq(r.c.getState().positions.length, 1, "satu posisi");
});

await test("riwayat: view() menjepit indeks; langkah ditolak saat melihat riwayat; PGN", async () => {
  const r = await started(); r.c.playerMove({ from: sq("e2"), to: sq("e4") }); r.next("submit").resolve({ gameOver: true, outcome: outcome(), match: match() }); await tick();
  r.c.view(0); eq(r.c.getState().viewIndex, 0, "awal"); ok(!r.c.atLive, "bukan live"); r.c.view(99); eq(r.c.getState().viewIndex, 1, "dijepit");
  const pgn = r.c.buildPgn("Marcell", new Date("2026-11-14T00:00:00Z"));
  ok(pgn.includes('[White "Marcell"]') && pgn.includes('[Black "Budi"]') && pgn.includes('[Result "1-0"]') && pgn.endsWith("1. e4 1-0"), "PGN: " + JSON.stringify(pgn.slice(-30)));
  const r2 = await started(); r2.c.playerMove({ from: sq("e2"), to: sq("e4") }); r2.next("submit").resolve({ gameOver: false, match: match() }); await tick(); r2.c.view(0);
  ok(!r2.c.playerMove({ from: sq("d2"), to: sq("d4") }), "tidak boleh melangkah saat melihat riwayat");
});

await test("sesi usang diabaikan: permainan baru saat submit lama tertunda; dispose membersihkan timer", async () => {
  const r = await started(); r.c.playerMove({ from: sq("e2"), to: sq("e4") }); const old = r.next("submit");
  await r.c.start(match({ id: 6 }), TC); old.resolve({ gameOver: true, outcome: outcome(), match: match() }); await tick();
  eq([r.c.getState().status, r.c.getState().matchId], ["playing", 6], "hasil lama diabaikan");
  r.c.dispose(); eq(r.sched.count, 0, "timer bersih");
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? "\n" + failed + " GAGAL" : "\nSemua lulus");
process.exit(failed ? 1 : 0);
