#!/usr/bin/env node
// Uji halaman /play (React murni): dasbor, kontrol waktu, matchmaking, permainan, premove, riwayat, hasil, simpan, replay, admin.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startStaticServer } from "./static-server.mjs";
import { installMockApi, makeUser } from "./mock-api.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { ChessGame, fromAlgebraic } = require(path.join(ROOT, "shared/chess-rules.js"));
const { server, port } = await startStaticServer(path.join(ROOT, "dist"));
const BASE = "http://localhost:" + port;
const browser = await chromium.launch();
let failed = 0;
const assert = (c, m) => { if (!c) throw new Error(m); };
const idx = (n) => (8 - +n[1]) * 8 + (n.charCodeAt(0) - 97);
const sq = (n) => '#chessboard .square[data-idx="' + idx(n) + '"]';

const FAKE_ENGINE = `(function(){window.NusantaraChess=window.NusantaraChess||{};window.NusantaraChess.StockfishEngine=class{async init(){}newGame(){}setElo(){}getBestMove(fen){return new Promise(r=>setTimeout(()=>r(window.__botMove||"e7e5"),50));}};})();`;

async function test(name, fn, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const calls = [];
  await installMockApi(ctx, { root: ROOT, loggedIn: true, user: makeUser(opts.user), calls });
  const game = new ChessGame();
  let moveNo = 0;
  const match = () => ({ id: "m1", fen: game.toFEN(), playerColor: "w", playerMs: 300000, botMs: 300000, bot: { name: "Agus", elo: 1400, flag: "🇮🇩", title: "FM" }, status: "active", category: "blitz", createdAt: Date.now() });
  const tc = { time: 300, inc: 0, category: "blitz" };
  const posts = [];
  await ctx.route(/:3000\/api\/match\//, async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname.replace(/^\/api/, "");
    const json = (b, s = 200) => route.fulfill({ status: s, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(b) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    if (p === "/match/find") { posts.push({ p, body: req.postDataJSON() }); return json({ match: match(), timeControl: tc }); }
    if (p === "/match/active") return json(opts.active ? { match: { ...match(), sanHistory: [], plySnapshots: undefined }, timeControl: tc } : { match: null });
    if (/\/move$/.test(p)) {
      const b = req.postDataJSON(); posts.push({ p, body: b });
      const mv = game.legalMovesFor(fromAlgebraic(b.from)).find((m) => m.to === fromAlgebraic(b.to));
      if (mv) game.applyMove(mv);
      moveNo++;
      if (opts.endAfter && moveNo >= opts.endAfter) return json({ gameOver: true, outcome: { result: "win", reason: "checkmate", eloBefore: 905, eloAfter: 917, eloChange: 12, opponentEloChange: -9, user: makeUser({ eloBlitz: 917, ...opts.user }) }, match: match() });
      return json({ gameOver: false, match: match() });
    }
    if (/\/resign$/.test(p)) { posts.push({ p }); return json({ gameOver: true, outcome: { result: "loss", reason: "resign", eloBefore: 905, eloAfter: 897, eloChange: -8, opponentEloChange: 8, user: makeUser({ eloBlitz: 897, ...opts.user }) }, match: match() }); }
    if (/\/abort$/.test(p)) { posts.push({ p }); return json({ ok: true }); }
    return json({ match: match() });
  });
  await ctx.route(/\/admin\/verify$/, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ valid: true, user: makeUser({ isAdminUnlocked: true }) }) }));
  await ctx.route(/vendor\/chess-engines\/stockfish-wrapper\.js/, (r) => r.fulfill({ status: 200, contentType: "application/javascript", body: FAKE_ENGINE }));
  await ctx.route(/unpkg\.com|cdnjs|googleapis|gstatic/, (r) => r.abort());
  await ctx.addInitScript(() => localStorage.setItem("nusantara_session_token", "tok"));
  const page = await ctx.newPage();
  const errors = [], dialogs = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => { dialogs.push(d.message()); d.accept(); });
  try {
    await page.goto(BASE + "/play");
    await page.waitForSelector("#dashboard-page.active");
    await fn({ page, posts, dialogs, calls });
    if (errors.length) throw new Error("pageerror: " + errors[0]);
    console.log("  PASS " + name);
  } catch (e) { failed++; console.log("  FAIL " + name + " -> " + String(e.message).split("\n")[0]); }
  await ctx.close();
}

async function startBlitz(page) {
  await page.click("#time-dropdown-trigger");
  await page.click('.time-option[data-time="300"]');
  assert((await page.textContent("#time-dropdown-trigger-label")) === "5+0", "label kontrol waktu");
  assert(!(await page.isDisabled("#find-match-btn")), "tombol cari lawan harus aktif");
  await page.click("#find-match-btn");
  await page.waitForSelector("#matchmaking-page.active");
  await page.waitForSelector("#game-page.active", { timeout: 8000 });
  await page.waitForFunction(() => document.querySelectorAll("#chessboard .square").length === 64 && document.querySelectorAll("#chessboard .piece").length === 32);
}

await test("dasbor: tombol cari nonaktif sebelum memilih waktu", async ({ page }) => {
  assert(await page.isDisabled("#find-match-btn"), "harus nonaktif");
  assert((await page.textContent("#find-match-btn")).includes("Pilih kontrol waktu"), "teks");
});

await test("kontrol waktu kustom", async ({ page, posts }) => {
  await page.click("#time-dropdown-trigger");
  await page.click("#time-custom-toggle");
  await page.fill("#time-custom-minutes", "3");
  await page.click("#time-custom-apply");
  assert((await page.textContent("#time-dropdown-trigger-label")) === "3+0", "label kustom");
  await page.click("#find-match-btn");
  await page.waitForSelector("#game-page.active", { timeout: 8000 });
  const f = posts.find((x) => x.p === "/match/find");
  assert(f && f.body.time === 180 && f.body.category === "blitz", "body find: " + JSON.stringify(f));
});

await test("batalkan pencarian kembali ke dasbor", async ({ page }) => {
  await page.click("#time-dropdown-trigger");
  await page.click('.time-option[data-time="60"][data-inc="0"]');
  await page.click("#find-match-btn");
  await page.click("#cancel-matchmaking-btn");
  await page.waitForSelector("#dashboard-page.active");
  assert((await page.textContent("#time-dropdown-trigger-label")).includes("Pilih"), "pilihan direset");
});

await test("permainan: klik langkah, bot membalas, jam, riwayat", async ({ page, posts }) => {
  await startBlitz(page);
  assert((await page.textContent("#game-opponent-name")) === "Agus", "nama lawan");
  assert((await page.textContent("#player-clock")) === "05:00", "jam");
  await page.click(sq("e2")); 
  assert((await page.locator("#chessboard .square.legal-move").count()) === 2, "dua petunjuk langkah");
  await page.click(sq("e4"));
  await page.waitForFunction(() => document.querySelectorAll("#move-history li .mv-b").length === 1, null, { timeout: 8000 });
  assert((await page.textContent("#move-history li")).includes("e4"), "SAN e4");
  assert(posts.filter((x) => /move$/.test(x.p)).length === 2, "dua langkah terkirim ke server");
  await page.click("#nav-back-btn");
  assert((await page.locator("#chessboard .square.last-move").count()) === 2, "sorotan langkah terakhir saat riwayat");
  assert((await page.locator("#move-history li.history-active").count()) === 1, "baris aktif");
  await page.click("#nav-forward-btn");
  assert(await page.isDisabled("#nav-forward-btn"), "maju nonaktif di akhir");
});

await test("seret bidak", async ({ page }) => {
  await startBlitz(page);
  const a = await page.locator(sq("d2")).boundingBox(), b = await page.locator(sq("d4")).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelectorAll("#move-history li").length >= 1);
  assert((await page.textContent("#move-history li")).includes("d4"), "d4 dimainkan lewat seret");
});

await test("premove: dipasang saat giliran bot lalu dijalankan", async ({ page, posts }) => {
  await startBlitz(page);
  await page.evaluate(() => { window.__botMove = "e7e5"; });
  await page.click(sq("e2")); await page.click(sq("e4"));
  // giliran bot: pilih g1 -> f3 sebagai premove
  await page.click(sq("g1"));
  assert((await page.locator("#chessboard .square.selected").count()) >= 1, "bidak premove terpilih");
  await page.click(sq("f3"));
  assert((await page.locator("#chessboard .square.premove-square").count()) === 2, "premove tampil");
  await page.waitForFunction(() => document.querySelectorAll("#move-history li").length >= 2, null, { timeout: 8000 });
  const sent = () => posts.filter((x) => /move$/.test(x.p)).map((x) => x.body.from + x.body.to);
  for (let i = 0; i < 40 && !sent().includes("g1f3"); i++) await page.waitForTimeout(100);
  assert(sent().includes("g1f3"), "premove terkirim: " + sent().join());
});

await test("menyerah -> overlay hasil, Elo, simpan, replay", async ({ page, dialogs }) => {
  await startBlitz(page);
  await page.click("#resign-btn");
  await page.waitForSelector("#game-result-overlay:not(.hidden)");
  assert((await page.textContent("#game-result-title")) === "Kalah", "judul");
  assert((await page.textContent("#game-result-subtitle")) === "Menyerah", "alasan");
  assert((await page.textContent("#game-result-elo")).includes("897"), "elo");
  assert((await page.textContent("#game-player-elo")) === "897", "elo pemain di panel");
  assert((await page.textContent("#game-player-elo-change")).includes("-8"), "perubahan elo");
  await page.click("#game-result-close-btn");
  await page.click("#options-btn");
  assert(await page.isVisible("#option-copy-pgn-btn"), "salin PGN tampil setelah selesai");
  await page.click("#option-close-btn");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("chessbot_saved_games") || "[]"));
  assert(saved.length === 1 && saved[0].result === "loss" && saved[0].plySnapshots.length === 1, "tersimpan: " + JSON.stringify(saved).slice(0, 120));
});

await test("main lagi memulai pencarian baru", async ({ page, posts }) => {
  await startBlitz(page);
  await page.click("#resign-btn");
  await page.waitForSelector("#game-result-overlay:not(.hidden)");
  await page.click("#game-result-again-btn");
  await page.waitForSelector("#matchmaking-page.active");
  await page.waitForSelector("#game-page.active", { timeout: 8000 });
  assert(posts.filter((x) => x.p === "/match/find").length === 2, "find dua kali");
});

await test("batalkan sebelum langkah pertama", async ({ page, posts }) => {
  await startBlitz(page);
  await page.click("#options-btn");
  await page.click("#option-cancel-btn");
  await page.waitForSelector("#dashboard-page.active");
  assert(posts.some((x) => /abort$/.test(x.p)), "abort terkirim");
});

await test("riwayat tersimpan + replay + autoplay", async ({ page }) => {
  const fens = ["rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1", "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2"];
  await page.evaluate((f) => localStorage.setItem("chessbot_saved_games", JSON.stringify([{ id: "g1", userId: 1, username: "TesterNusantara", playerColor: "w", opponentName: "Agus", opponentElo: 1400, eloChange: 12, timeControlCategory: "blitz", result: "win", sanHistory: ["e4", "e5"], plySnapshots: f, lastMoveSquaresPerPly: [{ from: 52, to: 36 }, { from: 12, to: 28 }], pgn: "1. e4 e5 *", endedAt: Date.now() }, { id: "x", userId: 2, username: "lain", plySnapshots: f, result: "win", endedAt: 1 }])), fens);
  await page.click("#open-saved-games-btn");
  await page.waitForSelector("#saved-games-page.active");
  assert((await page.locator(".saved-game-item").count()) === 1, "hanya milik pengguna");
  await page.click(".saved-game-item");
  await page.waitForSelector("#replay-page.active");
  assert((await page.locator("#replay-chessboard .piece").count()) === 32, "32 bidak");
  await page.click("#replay-nav-first-btn");
  assert(await page.isDisabled("#replay-nav-back-btn"), "mundur nonaktif");
  await page.click("#replay-nav-forward-btn");
  assert((await page.locator("#replay-chessboard .square.last-move").count()) === 2, "sorotan");
  await page.click("#replay-nav-first-btn");
  await page.selectOption("#replay-autoplay-speed", "350");
  await page.click("#replay-autoplay-btn");
  await page.waitForFunction(() => document.getElementById("replay-nav-last-btn").disabled, null, { timeout: 6000 });
  await page.click("#replay-back-btn");
  await page.waitForSelector("#saved-games-page.active");
});

await test("banner lanjutkan permainan aktif", async ({ page, posts }) => {
  await page.waitForSelector("#resume-banner:not(.hidden)");
  assert((await page.textContent("#resume-banner-subtitle")).includes("Agus"), "subjudul");
  await page.click("#resume-game-btn");
  await page.waitForSelector("#game-page.active");
  await page.waitForFunction(() => document.querySelectorAll("#chessboard .piece").length === 32);
}, { active: true });

await test("admin: kode, panel, validasi Elo", async ({ page }) => {
  await page.click("#dashboard-settings-btn");
  assert(!(await page.locator("#dashboard-settings-modal").getAttribute("class")).includes("hidden"), "modal terbuka");
  await page.fill("#admin-code-input", "abc");
  await page.click("#admin-unlock-btn");
  await page.waitForSelector("#admin-panel-section");
  await page.fill("#admin-elo-bullet", "100");
  await page.click("#admin-elo-save-btn");
  assert((await page.textContent("#admin-elo-error")).includes("1300"), "galat rentang");
  await page.keyboard.press("Escape");
  assert((await page.locator("#dashboard-settings-modal").getAttribute("class")).includes("hidden"), "Escape menutup");
});

await test("akhir permainan lewat langkah (server gameOver)", async ({ page }) => {
  await startBlitz(page);
  await page.click(sq("e2")); await page.click(sq("e4"));
  await page.waitForSelector("#game-result-overlay:not(.hidden)", { timeout: 8000 });
  assert((await page.textContent("#game-result-title")) === "Menang", "menang");
}, { endAfter: 1 });

await test("tamu: tanpa Elo dan tanpa penyimpanan", async ({ page }) => {
  await startBlitz(page);
  await page.click("#resign-btn");
  await page.waitForSelector("#game-result-overlay:not(.hidden)");
  assert((await page.evaluate(() => localStorage.getItem("chessbot_saved_games"))) === null, "tamu tidak disimpan");
}, { user: { isGuest: true } });

await browser.close(); server.close();
console.log(failed ? failed + " tes gagal" : "semua lulus");
process.exit(failed ? 1 : 0);
