#!/usr/bin/env node
// Uji halaman /gamereview (React murni): papan, langkah, variasi, promosi, analisis langsung, impor PGN/FEN/arsip, ulasan, tautan.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startStaticServer } from "./static-server.mjs";
import { installMockApi, makeUser } from "./mock-api.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { server, port } = await startStaticServer(path.join(ROOT, "dist"));
const BASE = "http://localhost:" + port;
const browser = await chromium.launch();
let failed = 0;
const assert = (c, m) => { if (!c) throw new Error(m); };

const FAKE_SF = `
let timer = null;
function emit(depth) { [["e2e4", 30], ["d2d4", 20], ["g1f3", 10]].forEach((p, i) => postMessage("info depth " + depth + " seldepth " + depth + " multipv " + (i + 1) + " score cp " + p[1] + " nodes 1000 pv " + p[0])); }
self.onmessage = (e) => { const c = String(e.data);
  if (c === "uci") postMessage("uciok"); else if (c === "isready") postMessage("readyok");
  else if (c === "stop") { if (timer) { clearInterval(timer); timer = null; postMessage("bestmove e2e4"); } }
  else if (c === "go infinite") { let d = 0; if (timer) clearInterval(timer); timer = setInterval(() => { d++; emit(d); }, 15); }
  else if (c.startsWith("go depth")) { emit(parseInt(c.split(" ")[2], 10)); postMessage("bestmove e2e4"); } };`;

const PGN = '[Event "Tes"]\n[White "Budi"]\n[Black "Ani"]\n[Result "1-0"]\n[Date "2026.01.02"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Qe2 b5 7. Bb3 d6 8. c3 O-O 1-0\n';
const REPORT = (n) => ({
  reviewData: Array.from({ length: n }, (_, i) => ({ cat: i === 1 ? "mistake" : i < 4 ? "book" : "best", moverWhite: i % 2 === 0, sacrifice: false })),
  accuracy: { w: 91.2, b: 74.5 }, estimatedRating: { w: 2100, b: 1500 },
  categoryCounts: { w: Object.fromEntries(["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "mistake", "miss", "blunder"].map((k) => [k, 1])), b: Object.fromEntries(["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "mistake", "miss", "blunder"].map((k) => [k, 2])) },
  phaseAccuracy: { w: { opening: { accuracy: 95, grade: "best" }, middlegame: { accuracy: null, grade: null }, endgame: { accuracy: null, grade: null } }, b: { opening: { accuracy: 80, grade: "good" }, middlegame: { accuracy: null, grade: null }, endgame: { accuracy: null, grade: null } } },
  phases: Array.from({ length: n }, () => "opening")
});

async function test(name, fn, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.width || 1280, height: 900 }, reducedMotion: "reduce" });
  await installMockApi(ctx, { root: ROOT, loggedIn: true, user: makeUser(), calls: [] });
  const sent = [];
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
  await ctx.route(/\/review\/analyze-game$/, (r) => { const b = r.request().postDataJSON(); sent.push(["analyze", b]); return json(r, { report: REPORT(b.moves.length) }); });
  await ctx.route(/\/review\/classify-move$/, (r) => { sent.push(["classify", r.request().postDataJSON()]); return json(r, { cat: "great", sacrifice: false }); });
  await ctx.route(/\/profile\/games\/g1$/, (r) => json(r, { game: { pgn: PGN } }));
  await ctx.route(/api\.chess\.com\/pub\/player\/[^/]+\/games\/archives$/, (r) => json(r, { archives: ["https://api.chess.com/pub/player/budi/games/2025/12", "https://api.chess.com/pub/player/budi/games/2026/01"] }));
  await ctx.route(/api\.chess\.com\/pub\/player\/budi\/games\/2026\/01$/, (r) => json(r, { games: [{ pgn: PGN, white: { username: "Budi", rating: 1500, result: "win" }, black: { username: "Ani", rating: 1400, result: "checkmated" }, end_time: 1767312000, time_class: "blitz" }] }));
  await ctx.route(/unpkg\.com|cdnjs|googleapis|gstatic|jsdelivr|lichess\.org/, (r) => r.abort());
  await ctx.route(/\/vendor\/stockfish\/stockfish-18-lite-single\.js$/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: FAKE_SF }));
  await ctx.addInitScript((h) => { try { localStorage.setItem("nusantara_session_token", "tok"); } catch (e) {} if (h) sessionStorage.setItem("nusantarachess.reviewHandoff", h); }, opts_handoff);
  const page = await ctx.newPage();
  const errors = [], dialogs = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => { dialogs.push(d.message()); d.accept(); });
  try {
    await page.goto(BASE + (opts.path || "/gamereview"));
    await page.waitForSelector("#board .sq", { state: "attached", timeout: 15000 });
    await page.waitForSelector("#authGateOverlay", { state: "hidden", timeout: 15000 });
    await page.waitForTimeout(150); // controller dibuat sesudah sesi terverifikasi
    await fn({ page, sent, dialogs });
    if (errors.length) throw new Error("pageerror: " + errors[0]);
    console.log("  PASS " + name);
  } catch (e) { failed++; console.log("  FAIL " + name + " -> " + String(e.message).split("\n")[0]); }
  await ctx.close();
}
let opts_handoff = null;
const mv = async (p, a, b) => { await p.click(`#board [data-sq="${a}"]`); await p.click(`#board [data-sq="${b}"]`); };
const chips = (p) => p.$$eval("#moveList .bc-san", (c) => c.map((x) => x.textContent));
const pick = async (p, key) => { if (await p.isHidden("#fmtOptions")) await p.click("#fmtToggle"); await p.click(`[data-import="${key}"]`); };

await test("papan awal: 64 kotak, 32 bidak, tab Analisis Game aktif", async ({ page }) => {
  assert((await page.locator("#board .sq").count()) === 64, "64 kotak");
  await page.waitForFunction(() => document.querySelectorAll("#board .piece").length === 32);
  assert((await page.getAttribute('.bc-tabs [data-tab="import"]', "class")).includes("active"), "tab import aktif");
  assert(await page.isHidden('.bc-tabs [data-tab="review"]'), "tab Ringkasan tersembunyi");
});

await test("klik langkah: chip, FEN, analisis langsung (panah + evaluasi)", async ({ page }) => {
  await mv(page, "e2", "e4");
  await page.waitForFunction(() => document.querySelectorAll("#moveList .bc-san").length === 1);
  assert((await chips(page))[0] === "e4", "chip e4");
  assert((await page.textContent("#fenOut")).includes("4P3"), "FEN berubah");
  await page.waitForFunction(() => document.querySelectorAll("#arrowsvg polygon").length === 3, null, { timeout: 8000 });
  await page.waitForFunction(() => /\d/.test(document.getElementById("evalLabelA").textContent));
});

await test("mundur/maju + variasi + bilah variasi", async ({ page }) => {
  await page.click('.bc-tabs [data-tab="moves"]');
  await mv(page, "e2", "e4");
  await page.click('[data-nav="prev"]');
  assert((await chips(page)).length === 1 && (await page.$$eval("#moveList .bc-san.cur", (c) => c.length)) === 0, "mundur tidak menghapus langkah");
  await mv(page, "d2", "d4");
  await page.waitForFunction(() => document.querySelectorAll("#moveList .bc-san.var").length >= 1);
  await page.click('[data-nav="prev"]');
  assert(await page.isVisible("#variationBar"), "bilah variasi tampil di percabangan");
  assert((await page.$$eval("#variationBar .ms-chip", (c) => c.length)) === 2, "dua cabang");
  await page.click('[data-nav="next"]');
  assert(await page.isDisabled('[data-nav="next"]'), "di ujung jalur");
});

await test("seret bidak", async ({ page }) => {
  const a = await page.locator('#board [data-sq="g1"]').boundingBox(), b = await page.locator('#board [data-sq="f3"]').boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 }); await page.mouse.up();
  await page.waitForFunction(() => document.querySelectorAll("#moveList .bc-san").length === 1);
  assert((await chips(page))[0] === "Nf3", "Nf3");
});

await test("FEN: promosi menampilkan pemilih; pilih Kuda", async ({ page }) => {
  await pick(page, "fen");
  await page.fill("#importInput", "8/P6k/8/8/8/8/8/K7 w - - 0 1");
  await page.click("#importSubmit");
  await page.waitForSelector('#tab-moves.active');
  await mv(page, "a7", "a8");
  await page.waitForSelector("#promoPicker:not([hidden])");
  await page.click('#promoPicker [data-p="n"]');
  await page.waitForFunction(() => document.querySelectorAll("#moveList .bc-san").length === 1);
  assert((await chips(page))[0].startsWith("a8=N"), "a8=N: " + (await chips(page))[0]);
});

await test("FEN tidak valid menampilkan galat", async ({ page }) => {
  await pick(page, "fen");
  await page.fill("#importInput", "bukan fen");
  await page.click("#importSubmit");
  await page.waitForSelector("#importError:not([hidden])");
  assert((await page.textContent("#importError")).includes("FEN tidak valid"), "pesan");
});

await test("balik papan", async ({ page }) => {
  assert((await page.getAttribute("#playerBottom", "data-side")) === "w", "putih di bawah");
  await page.click("#navFlip");
  assert((await page.getAttribute("#playerBottom", "data-side")) === "b", "hitam di bawah");
  assert((await page.getAttribute("#evalbar", "data-bottom")) === "b", "bar evaluasi ikut");
});

await test("pengaturan: buka, Escape menutup, opsi tersimpan", async ({ page }) => {
  await page.click("#settingsBtn");
  assert(await page.isVisible("#reviewSettingsMenu"), "terbuka");
  await page.selectOption("#arrowCount", "2");
  await page.keyboard.press("Escape");
  assert(await page.isHidden("#reviewSettingsMenu"), "tertutup");
  assert((await page.evaluate(() => localStorage.getItem("gr_arrow_count"))) === "2", "tersimpan");
});

await test("impor PGN -> ulasan lengkap -> ringkasan, grafik, lencana", async ({ page, sent }) => {
  await pick(page, "pgn");
  await page.fill("#importInput", PGN);
  await page.click("#importSubmit");
  await page.waitForSelector('#tab-review.active', { timeout: 15000 });
  const a = sent.find((x) => x[0] === "analyze");
  assert(a && a[1].moves.length === 16 && a[1].fens.length === 17, "payload analyze");
  assert((await page.textContent("#playerTop .pb-name")).includes("Ani"), "nama pemain");
  assert((await page.textContent(".bc-ratingbox.white")).includes("91.2"), "akurasi putih");
  assert(await page.isVisible("#reviewList .bc-chart svg"), "grafik");
  assert((await page.$$eval("#reviewList .phase-grade-btn[data-phase]", (b) => b.length)) === 2, "tombol fase");
  await page.click('#reviewList .phase-grade-btn[data-phase="opening"][data-side="w"]');
  assert((await page.textContent("#labelDetailBox")).includes("95.0%"), "detail fase");
  assert((await page.textContent('.bc-tabs [data-tab="import"]')).includes("Baru"), "label tab berubah");
  await page.click('.bc-tabs [data-tab="moves"]');
  await page.click('[data-nav="next"]'); await page.click('[data-nav="next"]');
  await page.waitForSelector("#board .movebadge");
  assert((await page.$$eval("#moveList .bc-ricon img", (i) => i.length)) >= 1, "ikon penilaian di daftar langkah");
});

await test("autoplay berjalan sampai akhir dan berhenti", async ({ page }) => {
  await pick(page, "pgn");
  await page.fill("#importInput", PGN);
  await page.click("#importSubmit");
  await page.waitForSelector('#tab-review.active', { timeout: 15000 });
  await page.click('.bc-tabs [data-tab="moves"]');
  await page.click("#settingsBtn"); await page.selectOption("#autoPlaySpeed", "350"); await page.keyboard.press("Escape");
  await page.click('[data-nav="play"]');
  assert((await page.getAttribute('[data-nav="play"]', "aria-pressed")) === "true", "memutar");
  await page.waitForFunction(() => document.querySelector('[data-nav="next"]').disabled, null, { timeout: 12000 });
  await page.waitForFunction(() => document.querySelector('[data-nav="play"]').getAttribute("aria-pressed") === "false");
});

await test("Salin PGN: toast + PGN memuat header dan variasi", async ({ page }) => {
  await mv(page, "e2", "e4"); await page.click('[data-nav="prev"]'); await mv(page, "d2", "d4");
  await page.evaluate(() => { navigator.clipboard.writeText = async (t) => { window.__copied = t; }; });
  await page.click('.bc-tabs [data-tab="moves"]');
  await page.click("#copyPgnBtn");
  await page.waitForSelector("#bcToast");
  const pgn = await page.evaluate(() => window.__copied);
  assert(pgn && pgn.includes('[White "?"]') && pgn.includes("1. e4 (1. d4)"), "PGN: " + String(pgn).replace(/\n/g, "|").slice(0, 160));
});

await test("arsip Chess.com: daftar bulan -> game -> ulasan", async ({ page }) => {
  await page.fill("#importInput", "budi");
  await page.click("#importSubmit");
  await page.waitForSelector("#tab-select.active");
  await page.waitForSelector("#selMonths .bc-month");
  assert((await page.$$eval("#selMonths .bc-month", (b) => b.length)) === 2, "dua bulan");
  assert((await page.textContent("#selMonths .bc-month")).includes("Januari"), "Januari dulu");
  await page.click('#selMonths .bc-month[data-i="0"]');
  await page.waitForSelector("#selMonths tbody tr");
  await page.click("#selMonths tbody tr");
  await page.waitForSelector('#tab-review.active', { timeout: 15000 });
  assert((await page.getAttribute("#playerBottom", "data-side")) === "w", "pengguna putih di bawah");
});

await test("arsip: pengguna tak dikenal -> galat dan kembali ke impor", async ({ page }) => {
  await page.route(/api\.chess\.com\/pub\/player\/hantu\/games\/archives$/, (r) => r.fulfill({ status: 404, body: "{}" }));
  await page.fill("#importInput", "hantu");
  await page.click("#importSubmit");
  await page.waitForSelector("#importError:not([hidden])");
  assert(await page.isVisible("#tab-import.active"), "kembali ke tab impor");
});

await test("tautan ?savedGameId= memuat game", async ({ page }) => {
  await page.waitForFunction(() => document.querySelectorAll("#moveList .bc-san").length === 16, null, { timeout: 10000 });
}, { path: "/gamereview?savedGameId=g1" });

opts_handoff = JSON.stringify({ pgn: PGN, playerColor: "b", ts: Date.now() });
await test("serah-terima dari /play: memuat, membalik papan, langsung mengulas", async ({ page }) => {
  await page.waitForSelector("#tab-review.active", { timeout: 15000 });
  assert((await page.getAttribute("#playerBottom", "data-side")) === "b", "papan dibalik untuk hitam");
}, { path: "/gamereview?handoff=1" });
opts_handoff = null;

await test("ulasan dapat dibatalkan", async ({ page }) => {
  await page.route(/\/review\/analyze-game$/, () => {});
  await pick(page, "pgn");
  await page.fill("#importInput", PGN);
  await page.click("#importSubmit");
  await page.waitForSelector("#tab-loading.active");
  await page.click("#scanCancel");
  await page.waitForSelector("#tab-moves.active, #tab-import.active");
});

await test("layar sempit (390 px): papan tampil dan bisa dimainkan", async ({ page }) => {
  const box = await page.locator("#board").boundingBox();
  assert(box.width >= 160 && box.width <= 390, "lebar papan " + box.width);
  await mv(page, "e2", "e4");
  await page.waitForFunction(() => document.querySelectorAll("#moveList .bc-san").length === 1);
}, { width: 390 });

await browser.close(); server.close();
console.log(failed ? failed + " tes gagal" : "semua lulus");
process.exit(failed ? 1 : 0);
