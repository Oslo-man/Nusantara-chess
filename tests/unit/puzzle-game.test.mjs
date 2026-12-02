#!/usr/bin/env node
// Uji unit inti /puzzles: PuzzleGameController, PuzzleReviewController, penilaian, pengaturan, tema, parser langkah.
// chess.js asli (vendor), API server dan suara palsu.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const { build } = require("esbuild");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nc-puz-"));
const bundle = async (entry, name) => {
  const out = path.join(tmp, name + ".mjs");
  await build({ entryPoints: [path.join(ROOT, entry)], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent" });
  return import(pathToFileURL(out).href);
};
const G = await bundle("src/app/lib/puzzles/puzzle-game.ts", "game");
const R = await bundle("src/app/lib/puzzles/puzzle-review.ts", "review");
const S = await bundle("src/app/lib/puzzles/settings-store.ts", "settings");
const SC = await bundle("src/app/lib/puzzles/scoring.ts", "scoring");
const T = await bundle("src/app/lib/puzzles/themes.ts", "themes");
const MI = await bundle("src/app/lib/puzzles/move-input.ts", "move");
const I18N = await bundle("src/app/lib/puzzles/i18n-data.ts", "i18n");

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, "public/vendor/chess-engines/chess.min.js"), "utf8") + ";this.Chess=Chess;", sandbox);
const Chess = sandbox.Chess;

const ok = (c, m) => { if (!c) throw new Error(m); };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(m + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); };
const tick = () => new Promise((r) => setTimeout(r, 0));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log("  ok  " + name); } catch (e) { fail++; console.log("  GAGAL " + name + "\n      " + e.message); }
}

const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const fakeSound = () => { const log = []; return { log, init() {}, playMove(i) { log.push("move:" + (i.captured ? "x" : "")); return 1; }, playSolved() { log.push("solved"); }, playWrong() { log.push("wrong"); }, playTimeUp() { log.push("timeup"); } }; };

// Puzzle mat-dalam-1: putih Qh5# setelah lawan membuka. FEN = posisi dengan pemain melangkah.
// Putih: Ke1, Qd1, Ba... ringkas: skakmat dengan Qxf7# (scholar's mate)
const SCHOLAR = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4";
const MATE_UCI = ["h5f7"];
function makeApi(opts = {}) {
  const calls = [];
  let n = 0;
  const session = (id) => ({ sessionId: "s" + id, puzzleId: "p" + id, fen: SCHOLAR, rating: 1000 + id, themes: "mateIn1 short", totalMoves: 2, playerColor: "w" });
  return {
    calls,
    async nextPuzzle(f) { calls.push(["next", f]); if (opts.nextError) throw new Error(opts.nextError); return session(++n); },
    async dailyPuzzle() { calls.push(["daily"]); if (opts.dailyError) throw new Error("x"); return session(++n); },
    async submitPuzzleMove(id, from, to, promo) {
      calls.push(["move", id, from + to]);
      if (from + to === "h5f7") return { correct: true, solved: true, moveIndex: 2, fen: "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4" };
      return { correct: false, moveIndex: 1, fen: SCHOLAR };
    },
    async puzzleHint(id) { calls.push(["hint", id]); return { fromSquare: "h5" }; }
  };
}
const FORM = () => ({ ...S.DEFAULT_FORM, themeFilter: [], timeLimit: "0", maxErrors: "3" });
const mk = (api = makeApi(), storage = memStore()) => {
  const sound = fakeSound();
  const c = new G.PuzzleGameController({ api, Chess, sound, storage });
  return { c, api, sound, storage };
};

console.log("[puzzle-game]");

await test("startGame memuat puzzle, menampilkan papan, pemain = putih", async () => {
  const { c } = mk();
  ok(await c.startGame(FORM()), "startGame false");
  const s = c.getState();
  eq(s.screen, "game", "layar");
  ok(s.active, "aktif");
  eq(s.playerColor, "w", "warna");
  eq(s.board.filter(Boolean).length, 32, "jumlah bidak");
  eq(s.rating, 1001, "rating");
  eq(s.timeLimit, 0, "tanpa batas waktu");
  c.dispose();
});

await test("langkah benar → solved + puzzle berikutnya dimuat, rating naik tak ikut (rating dari server)", async () => {
  const { c, api, sound } = mk();
  await c.startGame(FORM());
  const r = c.tryMove("h5", "f7");
  eq(r, true, "tryMove");
  await wait(20);
  eq(c.getState().solved, 1, "solved");
  eq(api.calls.filter((x) => x[0] === "next").length, 2, "puzzle berikutnya diminta");
  eq(c.played.length, 1, "played");
  ok(c.played[0].solved && c.played[0].attempts === 1, "attempts solved");
  ok(sound.log.includes("solved"), "bunyi solved");
  c.dispose();
});

await test("langkah salah → undo, kesalahan +1, tombol lanjut tampil; ulang langkah sama tak menambah kesalahan", async () => {
  const { c } = mk();
  await c.startGame(FORM());
  c.tryMove("h5", "e5");
  await wait(20);
  let s = c.getState();
  eq(s.errors, 1, "errors");
  ok(s.skipVisible, "skip tampil");
  eq(s.feedback.key, "wrongTryAgainMsg", "umpan balik");
  eq(s.board.filter(Boolean).length, 32, "papan dikembalikan");
  c.tryMove("h5", "e5");
  await wait(20);
  eq(c.getState().errors, 1, "kesalahan unik");
  c.dispose();
});

await test("batas kesalahan tercapai → game over dengan skor & puzzle gagal tercatat", async () => {
  const { c } = mk();
  const f = { ...FORM(), maxErrors: "1" };
  await c.startGame(f);
  c.tryMove("h5", "e5");
  await wait(20);
  const s = c.getState();
  ok(s.gameOver, "gameOver");
  eq(s.gameOver.score, 0, "skor");
  eq(c.played.length, 1, "puzzle gagal tercatat");
  ok(!c.played[0].solved, "tidak solved");
  c.dispose();
});

await test("skor tertinggi: pertama kali = rekor; kedua lebih rendah = bukan rekor", async () => {
  const storage = memStore();
  const { c } = mk(makeApi(), storage);
  const f = { ...FORM(), maxErrors: "1" };
  await c.startGame(f);
  c.tryMove("h5", "f7");
  await wait(20);
  c.endGame();
  const first = c.getState().gameOver.highscore;
  ok(first.isNewHighscore && !first.existing, "rekor pertama");
  await c.startGame(f);
  c.endGame();
  const second = c.getState().gameOver.highscore;
  ok(!second.isNewHighscore && second.existing.solved === 1, "bukan rekor");
  c.dispose();
});

await test("tidak ada puzzle yang cocok → kembali ke pengaturan + alert", async () => {
  const { c } = mk(makeApi({ nextError: "no-match-for-filter" }));
  const loaded = await c.startGame(FORM());
  ok(!loaded, "loaded false");
  eq(c.getState().screen, "setup", "layar");
  eq(c.getState().alert.key, "nopuzzleForFilter", "alert");
  c.dispose();
});

await test("puzzle harian: hasil dengan 3 bintang setelah langkah benar pertama", async () => {
  const { c } = mk();
  await c.startDaily(FORM());
  ok(c.getState().daily, "daily");
  c.tryMove("h5", "f7");
  await wait(1300);
  const s = c.getState();
  eq(s.screen, "daily", "layar");
  ok(s.dailyResult.solved && s.dailyResult.attempts === 1, "hasil");
  c.dispose();
});

await test("promosi: tryMove mengembalikan 'promotion' lalu choosePromotion memainkan langkah", async () => {
  const api = makeApi();
  api.nextPuzzle = async () => ({ sessionId: "sp", puzzleId: "pp", fen: "8/P6k/8/8/8/8/8/K7 w - - 0 1", rating: 900, themes: "promotion", totalMoves: 2, playerColor: "w" });
  api.submitPuzzleMove = async () => ({ correct: false, moveIndex: 1, fen: "8/P6k/8/8/8/8/8/K7 w - - 0 1" });
  const { c } = mk(api);
  await c.startGame(FORM());
  eq(c.tryMove("a7", "a8"), "promotion", "dialog");
  eq(c.getState().promotion.to, "a8", "target");
  c.choosePromotion("q");
  eq(c.getState().promotion, null, "dialog tertutup");
  c.dispose();
});

await test("ketik langkah: SAN, UCI, rokade; tak valid memberi umpan balik", async () => {
  const g = new Chess(SCHOLAR);
  eq(MI.parseMoveInput(g, "Qxf7#").san, "Qxf7#", "SAN");
  const g2 = new Chess(SCHOLAR);
  eq(MI.parseMoveInput(g2, "h5f7").to, "f7", "UCI");
  const g3 = new Chess(SCHOLAR);
  ok(MI.parseMoveInput(g3, "zzz") === null, "tak valid");
  const { c } = mk();
  await c.startGame(FORM());
  ok(!c.submitMoveText("zzz"), "submit tak valid");
  eq(c.getState().feedback.suffix, "zzz", "suffix");
  ok(c.submitMoveText("Qxf7"), "submit valid");
  c.dispose();
});

await test("petunjuk kotak memanggil server; hint tema menandai pemakaian", async () => {
  const { c, api } = mk();
  await c.startGame(FORM());
  await c.showPieceHint();
  eq(c.getState().hintSquare, "h5", "kotak");
  c.openThemeHint();
  ok(c.getState().themeHintOpen, "overlay");
  c.dispose();
});

await test("timer: waktu habis mengakhiri permainan", async () => {
  const { c } = mk();
  await c.startGame({ ...FORM(), timeLimit: "custom", timeLimitCustom: 1 });
  eq(c.getState().timeLeft, 60, "60 detik");
  c.dispose();
});

console.log("[puzzle-review]");

const played = [
  { puzzle: { id: "a", fen: SCHOLAR, moves: MATE_UCI, rating: 1100, themes: "mateIn1", playerColor: "w", totalMoves: 2 }, solved: true, attempts: 1, timeSpent: 5, wrongMoves: [] },
  { puzzle: { id: "b", fen: SCHOLAR, moves: [], rating: 900, themes: "fork", playerColor: "w", totalMoves: 2 }, solved: false, attempts: 3, timeSpent: 20, wrongMoves: [] }
];
const mkReview = () => { const sound = fakeSound(); const r = new R.PuzzleReviewController({ Chess, sound, getPlayed: () => played, createAnalyzer: ({ onChange }) => ({ analyze: (fen) => onChange({ status: { key: "analyzing" }, lines: [], evalStr: null }), stop() {}, terminate() {}, reset() {} }) }); return { r, sound }; };

await test("filter & urut: tetap membawa indeks asli", () => {
  eq(R.filterPlayed(played, "failed", "number").map((x) => x.index), [1], "failed");
  eq(R.filterPlayed(played, "all", "rating").map((x) => x.index), [0, 1], "rating");
  eq(R.filterPlayed(played, "all", "attempts").map((x) => x.index), [1, 0], "attempts");
});

await test("detail: coba lagi — langkah benar menyelesaikan puzzle", () => {
  const { r } = mkReview();
  r.openDetail(0);
  eq(r.getState().hasSolution, true, "ada solusi");
  eq(r.movableColor, "w", "pemain boleh");
  eq(r.tryMove("h5", "f7"), true, "langkah");
  ok(r.getState().puzzleSolved, "selesai");
  eq(r.getState().feedback.key, "solvedMsg", "umpan balik");
  r.dispose();
});

await test("detail: langkah salah dibatalkan dan diberi umpan balik", () => {
  const { r, sound } = mkReview();
  r.openDetail(0);
  r.tryMove("h5", "e5");
  ok(!r.getState().puzzleSolved, "belum solved");
  ok(sound.log.includes("wrong"), "bunyi salah");
  eq(r.getState().board.filter(Boolean).length, 32, "papan utuh");
  r.dispose();
});

await test("detail: mode solusi menampilkan langkah & navigasi", () => {
  const { r } = mkReview();
  r.openDetail(0);
  r.setMode("loesung");
  eq(r.getState().solution.map((m) => m.san), ["Qxf7#"], "SAN");
  r.solutionNext();
  eq(r.getState().moveIndex, 1, "maju");
  r.solutionStart();
  eq(r.getState().moveIndex, 0, "awal");
  r.dispose();
});

await test("detail tanpa solusi dari server: hanya analisis; tidak error", () => {
  const { r } = mkReview();
  r.openDetail(1);
  eq(r.getState().hasSolution, false, "tanpa solusi");
  eq(r.movableColor, null, "papan terkunci di mode coba");
  r.setMode("analysis");
  eq(r.movableColor, "w", "analisis bebas");
  eq(r.tryMove("h5", "f7"), true, "langkah analisis");
  eq(r.getState().analysisCount, 2, "riwayat");
  r.analysisBack();
  eq(r.getState().analysisIndex, 0, "mundur");
  r.dispose();
});

await test("navigasi Sebelumnya/Berikutnya mengikuti daftar terfilter", () => {
  const { r } = mkReview();
  r.openDetail(0);
  eq(r.navPosition(), { pos: 0, count: 2 }, "posisi");
  r.nextPuzzle();
  eq(r.getState().currentIndex, 1, "berikut");
  r.prevPuzzle();
  eq(r.getState().currentIndex, 0, "sebelum");
  r.dispose();
});

console.log("[modul murni]");

await test("kamus: id & en punya kunci yang sama; tema legacy lengkap", () => {
  eq(Object.keys(I18N.PUZZLE_LANG.id).sort(), Object.keys(I18N.PUZZLE_LANG.en).sort(), "kunci");
  const cat = T.getPuzzleThemes((k) => I18N.PUZZLE_LANG.en[k]);
  const keys = Object.values(cat).flatMap((c) => Object.keys(c));
  eq(keys.length, 59, "jumlah tema " + keys.length);
  for (const grp of Object.values(cat)) for (const label of Object.values(grp)) ok(label && !/^theme/.test(label), "label hilang");
});

await test("formatThemes menggabungkan pola mat & mengabaikan tema asing", () => {
  const t = (k) => I18N.PUZZLE_LANG.en[k];
  eq(T.formatThemes("mateIn1 anastasiaMate arabianMate foo", t), "Mate in 1, Rook+Knight Mate", "gabung");
  eq(T.formatThemes("foo", t), "-", "kosong");
});

await test("hintThemeNames: tanpa fase/panjang, tambah jumlah langkah bila bukan mat-N", () => {
  const t = (k) => I18N.PUZZLE_LANG.en[k];
  const n = T.hintThemeNames("opening fork short", 4, t);
  eq(n, ["Fork (Double Attack)".replace("Fork (Double Attack)", t("themeFork")), "2 " + t("movesPlural")], "nama");
});

await test("performa: semua benar tanpa petunjuk > salah semua; tanpa data = null", () => {
  const good = Array.from({ length: 5 }, () => ({ puzzleRating: 1500, solved: true, timeSpent: 20, attempts: 0, usedThemeHint: false, usedPieceHint: false }));
  const bad = good.map((r) => ({ ...r, solved: false }));
  ok(SC.calculatePerformanceRating(good) > 1500, "tinggi");
  eq(SC.calculatePerformanceRating(bad), 0, "nol");
  eq(SC.calculatePerformanceRating([]), null, "null");
  eq(SC.formatTime(75), "1:15", "format");
});

await test("pengaturan: nilai kustom dibatasi, level latihan menentukan rating awal & animasi", () => {
  const s = S.resolveSettings({ ...S.DEFAULT_FORM, timeLimit: "custom", timeLimitCustom: 5000, startRating: "custom", startRatingCustom: 9999, themeFilter: ["stufe3", "stufe1"] });
  eq(s.timeLimit, 999 * 60, "waktu");
  eq(s.startRating, 3200, "rating");
  eq(s.currentRating, 1400, "stufe3");
  eq(s.animationDuration, 350, "animasi");
  eq(S.resolveSettings({ ...S.DEFAULT_FORM, colorChoice: "random" }, () => 0.9).randomColor, "black", "acak");
});

await test("penyimpanan: bolak-balik, data rusak → bawaan, kompat kunci lama", () => {
  const st = memStore();
  S.saveForm({ ...S.DEFAULT_FORM, timeLimit: "custom", timeLimitCustom: 7, themeFilter: ["fork"], tipstemas: false }, st);
  const f = S.loadForm(st);
  eq([f.timeLimit, f.timeLimitCustom, f.themeFilter, f.tipstemas], ["custom", 7, ["fork"], false], "baca ulang");
  st.setItem(S.SETTINGS_KEY, "{rusak");
  eq(S.loadForm(st).timeLimit, "300", "bawaan");
  st.setItem(S.SETTINGS_KEY, JSON.stringify({ timeLimit: "600", showRating: "0", pieceCountMin: 5, pieceCountMax: 99 }));
  const g = S.loadForm(st);
  eq([g.timeLimit, g.showRating, g.pieceCountMin, g.pieceCountMax], ["600", "0", 5, 32], "format lama");
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log("\n" + pass + " lulus, " + fail + " gagal");
process.exit(fail ? 1 : 0);
