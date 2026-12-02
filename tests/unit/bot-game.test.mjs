#!/usr/bin/env node
// Uji unit BotGameController (inti permainan /bot): API & mesin palsu yang dikendalikan manual, aturan catur asli.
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nc-bot-"));
async function load(rel, name) {
  const o = path.join(tmp, name + ".mjs");
  await build({ entryPoints: [path.join(ROOT, rel)], bundle: true, format: "esm", platform: "node", outfile: o, logLevel: "silent" });
  return import(pathToFileURL(o).href);
}
const { BotGameController, START_FEN } = await load("src/app/lib/bot/bot-game.ts", "bot-game");
const { premoveTargets } = await load("src/app/lib/bot/premove.ts", "premove");
const { moveText, buildGamePgn } = await load("src/app/lib/bot/pgn.ts", "pgn");

const tick = () => new Promise((r) => setImmediate(r));
const sq = (n) => (8 - +n[1]) * 8 + (n.charCodeAt(0) - 97);
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(m + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); };
const ok = (c, m) => { if (!c) throw new Error(m); };

function rig(opts = {}) {
  const calls = [];
  const call = (name, args) => new Promise((resolve, reject) => calls.push({ name, args, resolve, reject }));
  const api = {
    startPractice: (...a) => call("start", a),
    submitPracticeMove: (...a) => call("submit", a),
    getPracticeState: (...a) => call("state", a),
    resignPractice: (...a) => call("resign", a)
  };
  const engines = [];
  const createEngine = (file) => {
    const e = { file, sent: [], searches: [], terminated: false,
      newGame() { this.sent.push("go"); }, setPosition(f) { this.sent.push("position " + f); },
      applyMove(u) { this.sent.push(u); },
      onInfo(l) { this.infoListener = l; return () => {}; },
      search(ms) { this.sent.push("search " + ms); return new Promise((resolve, reject) => this.searches.push({ resolve, reject })); },
      terminate() { this.terminated = true; this.searches.forEach((s) => s.reject({ kind: "terminated" })); } };
    engines.push(e); return e;
  };
  const sounds = [];
  const c = new BotGameController({ api, createEngine, ChessGame, searchMs: () => 1500, onMove: (k) => sounds.push(k) });
  const next = (name) => { const i = calls.findIndex((x) => x.name === name); if (i < 0) throw new Error("tidak ada panggilan " + name + "; ada: " + calls.map((x) => x.name)); return calls.splice(i, 1)[0]; };
  return { c, calls, engines, sounds, next, eng: () => engines[engines.length - 1] };
}
const OPTS = { character: "dimas", playerColor: "w", mode: "friendly", level: 3 };
async function startedWhite() { const r = rig(); r.c.newGame(OPTS); r.next("start").resolve({ match: { id: 7 } }); await tick(); return r; }

let failed = 0;
async function test(name, fn) { try { await fn(); console.log("  PASS " + name); } catch (e) { failed++; console.log("  FAIL " + name + " -> " + e.message); } }

await test("newGame putih: sesi dimulai tanpa gerakan mesin; mesin dapat go + position awal", async () => {
  const r = rig(); r.c.newGame(OPTS);
  eq(r.c.getState().status, "starting", "status awal");
  const s = r.next("start");
  eq(s.args, ["dimas", "w", undefined, { mode: "friendly", level: 3 }], "argumen startPractice");
  s.resolve({ match: { id: 7 } }); await tick();
  eq(r.c.getState().status, "playing", "status"); eq(r.c.getState().matchId, 7, "matchId");
  eq(r.eng().file, "vendor/chess-engines/dimas.js", "berkas mesin");
  eq(r.eng().sent, ["go", "position " + START_FEN], "pesan mesin"); ok(!r.eng().sent.some((m) => m.startsWith("search")), "tidak boleh mencari");
});

await test("newGame hitam: mesin langsung melangkah dan dilaporkan dengan mover=bot", async () => {
  const r = rig(); r.c.newGame({ ...OPTS, playerColor: "b" });
  r.next("start").resolve({ match: { id: 8 } }); await tick();
  eq(r.c.getState().thinking, true, "thinking"); eq(r.eng().sent.at(-1), "search 1500", "search ms");
  r.eng().searches[0].resolve("e2e4"); await tick();
  const sub = r.next("submit"); eq(sub.args, [8, "e2", "e4", null, "bot"], "submit engine");
  eq(r.c.getState().positions.length, 2, "posisi"); eq(r.c.getState().moves[0].san, "e4", "SAN");
  ok(r.c.isPlayersTurn, "giliran pemain setelah langkah mesin");
});

await test("alur langkah pemain: optimistis -> submit -> sinkron mesin -> cari -> langkah mesin dilaporkan", async () => {
  const r = await startedWhite();
  ok(r.c.canMove, "pemain boleh melangkah");
  ok(r.c.playerMove({ from: sq("e2"), to: sq("e4") }), "langkah diterima");
  eq(r.c.getState().positions.length, 2, "optimistis"); eq(r.c.getState().serverBusy, true, "busy");
  const first = r.next("submit"); eq(first.args, [7, "e2", "e4", null, "player"], "submit player");
  first.resolve({ gameOver: false, match: {} }); await tick();
  eq(r.eng().sent.slice(-2), ["e2e4", "search 1500"], "sinkron lalu cari");
  r.eng().searches[0].resolve("e7e5"); await tick();
  const sub = r.next("submit"); eq(sub.args, [7, "e7", "e5", null, "bot"], "submit engine");
  sub.resolve({ gameOver: false, match: {} }); await tick();
  const s = r.c.getState(); eq(s.serverBusy, false, "busy selesai"); eq(s.thinking, false, "thinking selesai"); eq(s.moves.map((m) => m.san), ["e4", "e5"], "riwayat");
});

await test("langkah pemain ditolak saat server sibuk; dengan allowWhileBusy ditunda dan dikirim setelah langkah mesin diterima", async () => {
  const r = await startedWhite();
  r.c.playerMove({ from: sq("e2"), to: sq("e4") });
  r.next("submit").resolve({ gameOver: false, match: {} }); await tick();
  r.eng().searches[0].resolve("e7e5"); await tick();
  const engineSub = r.next("submit"); // menggantung: server sibuk
  ok(r.c.isPlayersTurn, "giliran pemain walau server sibuk");
  ok(!r.c.playerMove({ from: sq("g1"), to: sq("f3") }), "default ditolak saat sibuk");
  ok(r.c.playerMove({ from: sq("g1"), to: sq("f3") }, { allowWhileBusy: true }), "ditunda diterima");
  eq(r.calls.length, 0, "belum dikirim sebelum langkah mesin diterima");
  engineSub.resolve({ gameOver: false, match: {} }); await tick();
  eq(r.next("submit").args, [7, "g1", "f3", null, "player"], "terkirim setelahnya");
});

await test("game over dari server: menang, remis, kalah; tidak mencari lagi; langkah ditolak", async () => {
  for (const [res, want] of [["win", "win"], ["draw", "draw"], ["loss", "loss"], [undefined, "loss"]]) {
    const r = await startedWhite();
    r.c.playerMove({ from: sq("e2"), to: sq("e4") });
    r.next("submit").resolve({ gameOver: true, match: { result: res } }); await tick();
    eq(r.c.getState().status, "over", "status " + res); eq(r.c.getState().result, want, "hasil " + res);
    ok(!r.eng().sent.some((m) => m.startsWith("search")), "tidak boleh mencari setelah selesai");
    ok(!r.c.playerMove({ from: sq("d2"), to: sq("d4") }), "langkah setelah selesai ditolak");
  }
});

await test("server menolak langkah: pesan galat + sinkron ulang dari server memulihkan posisi", async () => {
  const r = await startedWhite();
  r.c.playerMove({ from: sq("e2"), to: sq("e4") });
  r.next("submit").reject(new Error("langkah ilegal")); await tick();
  ok(r.c.getState().error.includes("Server menolak langkah ini: langkah ilegal"), "pesan galat");
  eq(r.c.getState().serverBusy, false, "busy dilepas");
  r.next("state").resolve({ match: { id: 7, character: "dimas", playerColor: "w", mode: "friendly", status: "active", uciHistory: [], sanHistory: [], fen: START_FEN } }); await tick();
  eq(r.c.getState().positions.length, 1, "posisi dipulihkan"); ok(r.c.isPlayersTurn, "giliran pemain lagi");
});

await test("promosi: tanpa pilihan otomatis menjadi vezir; promosi eksplisit dihormati", async () => {
  for (const [promo, want] of [[undefined, "q"], ["n", "n"]]) {
    const r = rig(); r.c.newGame({ ...OPTS, startFen: "8/P6k/8/8/8/8/8/K7 w - - 0 1" });
    r.next("start").resolve({ match: { id: 9 } }); await tick();
    ok(r.c.playerMove({ from: sq("a7"), to: sq("a8"), promotion: promo }), "promosi diterima");
    eq(r.next("submit").args, [9, "a7", "a8", want, "player"], "promosi terkirim");
  }
});

await test("langkah ilegal / bukan giliran / bukan bidak sendiri ditolak tanpa panggilan API", async () => {
  const r = await startedWhite();
  ok(!r.c.playerMove({ from: sq("e2"), to: sq("e5") }), "ilegal"); ok(!r.c.playerMove({ from: sq("e7"), to: sq("e5") }), "bidak lawan");
  ok(!r.c.canPick(sq("e7")) && r.c.canPick(sq("e2")), "canPick");
  eq(r.calls.length, 0, "tanpa API");
});

await test("resume: replay riwayat UCI; mesin melangkah bila giliran lawan; FEN beda -> pakai FEN; FEN rusak -> gagal", async () => {
  const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
  const m = { id: 5, character: "dimas", playerColor: "w", mode: "friendly", status: "active", uciHistory: ["e2e4"], sanHistory: ["e4"], fen: AFTER_E4 };
  const r = rig(); ok(r.c.resume(m), "resume berhasil");
  eq(r.c.getState().positions.length, 2, "riwayat direplay"); eq(r.c.getState().moves[0].by, "player", "pelaku langkah");
  eq(r.eng().sent[0], "position " + AFTER_E4.replace(" e3 ", " e3 "), "posisi mesin"); eq(r.c.getState().thinking, true, "mesin mencari (giliran hitam)");
  const r2 = rig(); ok(r2.c.resume({ ...m, fen: START_FEN.replace("w KQkq", "b KQkq") }), "fallback ke FEN");
  eq(r2.c.getState().positions.length, 1, "fallback: satu posisi"); eq(r2.c.getState().moves.length, 0, "fallback: tanpa riwayat");
  const r3 = rig(); ok(!r3.c.resume({ ...m, uciHistory: [], sanHistory: [], fen: "bukan-fen" }), "FEN rusak gagal"); eq(r3.c.getState().status, "idle", "kembali idle");
});

await test("riwayat: view() mengubah tampilan & sorotan; langkah hanya diterima di posisi live", async () => {
  const r = await startedWhite();
  r.c.playerMove({ from: sq("e2"), to: sq("e4") }); r.next("submit").resolve({ gameOver: false, match: {} }); await tick();
  r.eng().searches[0].resolve("e7e5"); await tick(); r.next("submit").resolve({ gameOver: false, match: {} }); await tick();
  eq(r.c.getState().positions.length, 3, "3 posisi");
  r.c.view(0); eq(r.c.getState().viewIndex, 0, "awal"); eq(r.c.getState().lastMove, null, "tanpa sorotan di awal");
  ok(!r.c.canMove && !r.c.playerMove({ from: sq("d2"), to: sq("d4") }), "tidak boleh melangkah saat melihat riwayat");
  r.c.view(1); eq(r.c.getState().lastMove, { from: sq("e2"), to: sq("e4") }, "sorotan langkah 1");
  r.c.view(99); eq(r.c.getState().viewIndex, 2, "dijepit ke live"); ok(r.c.canMove, "boleh melangkah lagi");
});

await test("respons usang diabaikan: newGame baru saat startPractice lama masih tertunda", async () => {
  const r = rig(); r.c.newGame(OPTS); const a = r.next("start");
  r.c.newGame({ ...OPTS, character: "adit" }); const b = r.next("start");
  b.resolve({ match: { id: 2 } }); await tick(); a.resolve({ match: { id: 1 } }); await tick();
  eq(r.c.getState().matchId, 2, "matchId harus milik permainan baru"); eq(r.c.getState().character, "adit", "karakter");
  ok(r.engines[0].terminated, "mesin lama dihentikan");
});

await test("galat mesin: 'message' -> galat; superseded/terminated diabaikan; langkah ilegal dari mesin -> galat", async () => {
  const r = rig(); r.c.newGame({ ...OPTS, playerColor: "b" }); r.next("start").resolve({ match: { id: 3 } }); await tick();
  r.eng().searches[0].reject({ kind: "superseded", message: "x" }); await tick(); eq(r.c.getState().error, null, "superseded diabaikan");
  const r2 = rig(); r2.c.newGame({ ...OPTS, playerColor: "b" }); r2.next("start").resolve({ match: { id: 3 } }); await tick();
  r2.eng().searches[0].reject({ kind: "engine", message: "FEN tidak valid" }); await tick();
  ok(r2.c.getState().error.includes("Mesin gagal: FEN tidak valid") && !r2.c.getState().thinking, "galat mesin");
  const r3 = rig(); r3.c.newGame({ ...OPTS, playerColor: "b" }); r3.next("start").resolve({ match: { id: 3 } }); await tick();
  r3.eng().searches[0].resolve("e2e5"); await tick(); ok(r3.c.getState().error.includes("tidak valid"), "langkah ilegal mesin");
});

await test("startPractice gagal -> galat & idle; FEN awal tidak valid -> newGame false", async () => {
  const r = rig(); r.c.newGame(OPTS); r.next("start").reject(new Error("offline")); await tick();
  ok(r.c.getState().error.includes("Tidak bisa memulai sesi di server: offline") && r.c.getState().status === "idle", "galat mulai");
  const r2 = rig(); ok(!r2.c.newGame({ ...OPTS, startFen: "ngawur" }), "FEN buruk"); eq(r2.c.getState().error, "FEN tidak valid.", "pesan");
});

await test("resign memanggil server (galat diabaikan); dispose menghentikan mesin dan membersihkan pendengar", async () => {
  const r = await startedWhite();
  const p = r.c.resign(); r.next("resign").reject(new Error("x")); await p;
  let n = 0; r.c.subscribe(() => n++); r.c.dispose(); r.c.view(0);
  ok(r.eng().terminated, "mesin dihentikan"); eq(n, 0, "tidak ada notifikasi setelah dispose");
});

const names = (list) => list.map((i) => "abcdefgh"[i % 8] + (8 - Math.floor(i / 8))).sort();
const board = (fen) => ChessGame.fromFEN(fen).board;

await test("premoveTargets: kuda, benteng terhalang, pion, raja tidak boleh ke raja sendiri, rokade, arah pion hitam", () => {
  const b = board(START_FEN);
  eq(names(premoveTargets(b, sq("b1"))), ["a3", "c3", "d2"], "kuda b1 (bidak sendiri non-raja boleh jadi target)");
  eq(names(premoveTargets(b, sq("a1"))), ["a2", "b1"], "benteng a1 terhalang");
  eq(names(premoveTargets(b, sq("e2"))), ["d3", "e3", "e4", "f3"], "pion e2");
  eq(premoveTargets(b, sq("e4")), [], "kotak kosong");
  eq(names(premoveTargets(board("4k3/8/8/8/8/8/8/R3K3 w - - 0 1"), sq("a1"))), ["a2", "a3", "a4", "a5", "a6", "a7", "a8", "b1", "c1", "d1"], "benteng berhenti sebelum raja sendiri");
  const castle = names(premoveTargets(board("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"), sq("e1")));
  ok(castle.includes("g1") && castle.includes("c1"), "rokade kedua sisi");
  eq(names(premoveTargets(b, sq("e7"))), ["d6", "e5", "e6", "f6"], "pion hitam maju ke bawah layar (baris naik)");
  ok(names(premoveTargets(board("4k3/8/8/8/8/8/8/R3K3 w - - 0 1"), sq("a1"))).includes("a8"), "slide sampai tepi");
  ok(names(premoveTargets(board("r3k3/8/8/8/8/8/8/R3K3 w - - 0 1"), sq("a1"))).includes("a8"), "bidak lawan jadi target lalu berhenti");
});

await test("PGN: nomor langkah ala papan lama, header & hasil, FEN kustom, kosong -> string kosong", async () => {
  const r = await startedWhite();
  r.c.playerMove({ from: sq("e2"), to: sq("e4") }); r.next("submit").resolve({ gameOver: false, match: {} }); await tick();
  r.eng().searches[0].resolve("e7e5"); await tick(); r.next("submit").resolve({ gameOver: true, match: { result: "win" } }); await tick();
  const st = r.c.getState();
  eq(moveText(st.moves, st.positions), "1. e4 e5 ", "teks langkah");
  const base = { moves: st.moves, positions: st.positions, playerColor: "w", result: "win", startFen: null, username: "Marcell", botName: "Dimas", date: new Date("2026-11-13T10:00:00Z") };
  const pgn = buildGamePgn(base);
  ok(pgn.includes('[White "Marcell"]') && pgn.includes('[Black "Dimas"]') && pgn.includes('[Result "1-0"]') && pgn.includes('[Date "2026.11.13"]'), "header");
  ok(pgn.endsWith("\n\n1. e4 e5 1-0"), "badan: " + JSON.stringify(pgn.slice(-20)));
  ok(buildGamePgn({ ...base, playerColor: "b", result: "loss" }).includes('[Black "Marcell"]') && buildGamePgn({ ...base, playerColor: "b", result: "loss" }).includes('[Result "1-0"]'), "pemain hitam kalah");
  ok(buildGamePgn({ ...base, result: "draw" }).includes('[Result "1/2-1/2"]') && buildGamePgn({ ...base, result: null }).includes('[Result "*"]'), "remis dan berjalan");
  ok(buildGamePgn({ ...base, startFen: "8/8/8/8/8/8/8/K6k w - - 0 1" }).includes('[SetUp "1"]\n[FEN "8/8/8/8/8/8/8/K6k w - - 0 1"]'), "FEN kustom");
  eq(buildGamePgn({ ...base, moves: [], positions: [st.positions[0]] }), "", "tanpa langkah");
  eq(moveText([{ san: "Kb1" }], [ChessGame.fromFEN("8/8/8/8/8/8/8/K6k b - - 0 1")]), "Kb1 ", "langkah hitam pertama tanpa nomor");
});

await test("premove: dijalankan setelah mesin melangkah (ditunda sampai langkah mesin diterima); premove ilegal dibuang diam-diam", async () => {
  const r = await startedWhite();
  r.c.playerMove({ from: sq("e2"), to: sq("e4") }); r.next("submit").resolve({ gameOver: false, match: {} }); await tick();
  r.c.setPremove({ from: sq("g1"), to: sq("f3") });
  r.eng().searches[0].resolve("e7e5"); await tick();
  eq(r.c.getState().premove, null, "premove dikonsumsi");
  eq(r.c.getState().moves.map((m) => m.uci), ["e2e4", "e7e5", "g1f3"], "langkah premove terpasang optimistis");
  const botSub = r.next("submit"); eq(botSub.args[4], "bot", "langkah mesin dulu"); eq(r.calls.length, 0, "premove belum dikirim");
  botSub.resolve({ gameOver: false, match: {} }); await tick();
  eq(r.next("submit").args, [7, "g1", "f3", null, "player"], "premove dikirim setelah langkah mesin diterima");
  const r2 = await startedWhite();
  r2.c.playerMove({ from: sq("e2"), to: sq("e4") }); r2.next("submit").resolve({ gameOver: false, match: {} }); await tick();
  r2.c.setPremove({ from: sq("a1"), to: sq("a5") });
  r2.eng().searches[0].resolve("e7e5"); await tick();
  eq(r2.c.getState().premove, null, "premove ilegal dibuang"); eq(r2.c.getState().moves.length, 2, "tanpa langkah tambahan");
  r2.c.setPremove({ from: sq("a2"), to: sq("a3") }); r2.c.view(0); eq(r2.c.getState().premove, null, "view() menghapus premove");
});

await test("undo: kembali ke giliran pemain, buka sesi baru dari posisi itu; ditolak saat server sibuk / tanpa langkah", async () => {
  const r = await startedWhite();
  ok(!r.c.undo(), "tanpa langkah");
  r.c.playerMove({ from: sq("e2"), to: sq("e4") }); r.next("submit").resolve({ gameOver: false, match: {} }); await tick();
  r.eng().searches[0].resolve("e7e5"); await tick();
  ok(!r.c.undo(), "ditolak saat server sibuk (langkah mesin belum diterima)");
  r.next("submit").resolve({ gameOver: false, match: {} }); await tick();
  ok(r.c.undo(), "undo berhasil");
  const s = r.c.getState(); eq(s.positions.length, 1, "kembali ke posisi awal"); eq(s.moves.length, 0, "tanpa langkah"); eq(s.status, "starting", "membuka sesi baru");
  const st = r.next("start"); eq(st.args[0], "dimas", "karakter"); eq(st.args[1], "w", "warna"); eq(st.args[2], START_FEN, "FEN posisi hasil undo");
  ok(r.engines[0].terminated, "mesin lama dihentikan"); st.resolve({ match: { id: 99 } }); await tick();
  eq(r.c.getState().matchId, 99, "sesi baru"); ok(r.c.canMove, "pemain bisa melangkah lagi");
});

await test("changeFen: FEN valid memulai permainan dengan pemain = sisi yang jalan; FEN tidak valid tidak mengubah permainan", async () => {
  const r = await startedWhite();
  r.c.playerMove({ from: sq("e2"), to: sq("e4") });
  const before = r.c.getState();
  ok(String(r.c.changeFen("ngawur")).includes("FEN tidak valid"), "pesan galat"); ok(r.c.getState() === before, "state tidak berubah");
  eq(r.c.changeFen("4k3/8/8/8/8/8/4P3/4K3 b - - 0 1"), null, "berhasil");
  const st = r.next("start"); eq(st.args[1], "b", "pemain memegang hitam"); eq(st.args[2], "4k3/8/8/8/8/8/4P3/4K3 b - - 0 1", "startFen terkirim");
  eq(r.c.getState().startFen, "4k3/8/8/8/8/8/4P3/4K3 b - - 0 1", "startFen tersimpan untuk PGN");
});

await test("info mesin masuk ke state; suara: gerak, tangkap, skak, rokade, promosi", async () => {
  const r = await startedWhite(); r.eng().infoListener("Ply:3"); eq(r.c.getState().info, "Ply:3", "info mesin");
  const cases = [["r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "e1", "g1", "castle"], ["4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", "e4", "d5", "capture"],
    ["4k3/8/8/8/8/8/8/R3K3 w - - 0 1", "a1", "a8", "check"], ["7k/P7/8/8/8/8/8/K7 w - - 0 1", "a7", "a8", "promote"], [START_FEN, "e2", "e4", "move"]];
  for (const [fen, a, b, want] of cases) {
    const g = rig(); g.c.newGame({ ...OPTS, startFen: fen }); g.next("start").resolve({ match: { id: 1 } }); await tick();
    ok(g.c.playerMove({ from: sq(a), to: sq(b) }), "langkah " + a + b); eq(g.sounds, [want], "suara " + want);
  }
});

await test("leave: mesin dihentikan; langkah yang sudah terkirim tetap selesai tanpa pencarian baru; newGame berikutnya aktif lagi", async () => {
  const r = await startedWhite();
  ok(r.c.playerMove({ from: sq("e2"), to: sq("e4") }), "langkah e4");
  const sub = r.next("submit"); const n = r.engines.length;
  r.c.setPremove({ from: sq("g1"), to: sq("f3") });
  r.c.leave();
  ok(r.eng().terminated, "mesin dihentikan"); eq(r.c.getState().thinking, false, "tidak berpikir"); eq(r.c.getState().premove, null, "premove dibuang");
  sub.resolve({ gameOver: false, match: { id: 7 } }); await tick();
  eq(r.c.getState().serverBusy, false, "server tidak sibuk lagi"); eq(r.engines.length, n, "tidak ada mesin baru setelah leave");
  eq(r.calls.filter((x) => x.name === "submit").length, 0, "tidak ada langkah baru dikirim setelah leave");
  r.c.newGame(OPTS); r.next("start").resolve({ match: { id: 8 } }); await tick();
  ok(r.engines.length === n + 1 && !r.eng().terminated, "newGame membuat mesin baru lagi"); eq(r.c.getState().matchId, 8, "sesi baru");
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? "\n" + failed + " GAGAL" : "\nSemua lulus");
process.exit(failed ? 1 : 0);
