#!/usr/bin/env node
// Uji halaman /bot (React murni): pilih lawan, permainan, seret, premove, riwayat, undo, menyerah, pengaturan, FEN, game over, resume.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startStaticServer } from "./static-server.mjs";
import { installMockApi, makeUser } from "./mock-api.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const { chromium } = createRequire(import.meta.url)("playwright");
const { server, port } = await startStaticServer(path.join(ROOT, "dist"));
const BASE = "http://localhost:" + port;
const browser = await chromium.launch();
let failed = 0;
const assert = (c, m) => { if (!c) throw new Error(m); };
const idx = (n) => (8 - +n[1]) * 8 + (n.charCodeAt(0) - 97);
const td = (n) => '#board td[data-idx="' + idx(n) + '"]';
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

async function test(name, fn, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await installMockApi(ctx, { root: ROOT, loggedIn: true, user: makeUser(), calls: [] });
  if (opts.activeMatch) await ctx.route(/\/practice\/active$/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ match: opts.activeMatch }) }));
  await ctx.route(/unpkg\.com|cdnjs|googleapis|gstatic/, (r) => r.abort());
  await ctx.addInitScript(() => localStorage.setItem("nusantara_session_token", "tok"));
  const page = await ctx.newPage();
  const errors = [], reqs = [], dialogs = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => { dialogs.push(d.message()); d.accept(); });
  page.on("request", (r) => { if (r.method() === "POST" && /\/practice\//.test(r.url())) reqs.push({ url: new URL(r.url()).pathname.replace(/^\/api/, ""), body: r.postDataJSON() }); });
  try {
    await page.goto(BASE + "/bot");
    await page.waitForFunction(() => document.querySelectorAll(".character-card").length === 8);
    await fn({ page, reqs, dialogs });
    if (errors.length) throw new Error("pageerror: " + errors[0]);
    console.log("  PASS " + name);
  } catch (e) { failed++; console.log("  FAIL " + name + " -> " + String(e.message).split("\n")[0]); }
  await ctx.close();
}
const moves = (reqs) => reqs.filter((r) => /\/move$/.test(r.url));
const starts = (reqs) => reqs.filter((r) => /\/start$/.test(r.url));
async function begin(page, id, { tools = false } = {}) {
  await page.click('.character-card[data-character="' + id + '"]');
  if (tools) await page.click(".mode-toggle");
  await page.click("#opponent-select-start-btn");
  await page.waitForFunction(() => { const b = document.getElementById("board"); return b && b.querySelectorAll("td.board-td").length === 64 && b.querySelectorAll(".chess-piece").length === 32 && b.getBoundingClientRect().width > 150; });
  await page.waitForTimeout(250); // sesi server dimulai
}
const waitMoves = (page, reqs, n, ms = 15000) => page.waitForFunction((x) => window.__n >= x, n, { timeout: 1 }).catch(async () => { const t0 = Date.now(); while (Date.now() - t0 < ms && moves(reqs).length < n) await page.waitForTimeout(150); assert(moves(reqs).length >= n, "hanya " + moves(reqs).length + " langkah terkirim, diharapkan " + n); });

await test("pilih lawan: satu kartu terpilih, Mulai aktif; toggle alat menyalakan mode; belum ada sesi server sebelum Mulai", async ({ page, reqs }) => {
  assert(await page.locator("#opponent-select-start-btn").isDisabled(), "Mulai harus nonaktif sebelum memilih");
  await page.click('.character-card[data-character="adit"]');
  await page.waitForFunction(() => !document.getElementById("opponent-select-start-btn").disabled);
  await page.click('.character-card[data-character="dimas"]');
  await page.waitForFunction(() => [...document.querySelectorAll(".character-card.is-selected")].map((c) => c.dataset.character).join() === "dimas");
  assert((await page.getAttribute('.character-card[data-character="adit"]', "aria-checked")) === "false", "adit harus tidak terpilih");
  await page.click(".mode-toggle");
  await page.waitForFunction(() => document.getElementById("opponent-tools-toggle").checked);
  assert(starts(reqs).length === 0, "memilih kartu tidak boleh membuka sesi server");
});

await test("mulai: papan 64 kotak/32 bidak berukuran wajar, nama lawan, sesi dimulai dengan parameter benar", async ({ page, reqs }) => {
  await begin(page, "dimas");
  assert((await page.textContent("#engineName")).trim() === "Dimas", "nama lawan"); assert((await page.textContent("#botOpponentElo")).trim() === "1650", "Elo lawan");
  assert((await page.getAttribute("#opponentAvatar", "src")) === "images/dimas.svg", "avatar bot memakai SVG");
  assert(await page.locator("#opponent-select-screen").evaluate((e) => e.classList.contains("hidden")), "layar pilih lawan harus tersembunyi");
  const s = starts(reqs); assert(s.length === 1, "satu sesi dimulai");
  assert(s[0].body.character === "dimas" && s[0].body.playerColor === "w" && s[0].body.mode === "challenge", "parameter sesi: " + JSON.stringify(s[0].body));
  const cell = await page.locator(td("e4")).boundingBox(); assert(cell.width >= 28 && cell.width <= 88, "ukuran kotak " + cell.width);
});

await test("langkah klik-klik: server menerima langkah pemain lalu balasan bot; PGN diperbarui; sorotan langkah terakhir", async ({ page, reqs }) => {
  await begin(page, "adit");
  await page.click(td("e2"));
  await page.waitForFunction(() => document.querySelectorAll("#board .move-hint").length === 2);
  await page.click(td("e4"));
  await waitMoves(page, reqs, 2);
  const m = moves(reqs); assert(m[0].body.from === "e2" && m[0].body.to === "e4" && m[0].body.mover === "player", "langkah pemain: " + JSON.stringify(m[0].body));
  assert(m[1].body.mover === "bot", "langkah bot dilaporkan sebagai bot: " + JSON.stringify(m[1].body));
  await page.waitForFunction(() => document.querySelectorAll("#board td.last-move").length === 2);
  await page.click("#navPrev"); // buka riwayat lewat tombol; PGN ada di modal pengaturan
  await page.evaluate(() => document.querySelector(".icon-btn").click());
  await page.waitForFunction(() => document.getElementById("PgnTextBox").value.startsWith("1. e4 "));
});

await test("seret bidak (drag) memainkan langkah dan menampilkan bidak hantu", async ({ page, reqs }) => {
  await begin(page, "adit");
  const a = await page.locator(td("d2")).boundingBox(), b = await page.locator(td("d4")).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 - 10, { steps: 3 });
  await page.waitForSelector(".piece-ghost"); assert(await page.locator(td("d2") + " .chess-piece").evaluate((e) => e.classList.contains("is-dragging-source")), "asal harus is-dragging-source");
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 }); await page.mouse.up();
  await waitMoves(page, reqs, 1);
  assert(moves(reqs)[0].body.from === "d2" && moves(reqs)[0].body.to === "d4", "langkah d2d4");
  assert((await page.locator(".piece-ghost").count()) === 0, "bidak hantu hilang");
});

await test("klik ulang bidak terpilih membatalkan pilihan; klik kotak kosong tak valid membersihkan", async ({ page }) => {
  await begin(page, "adit");
  await page.click(td("g1")); await page.waitForSelector("#board td.selected");
  await page.click(td("g1")); await page.waitForFunction(() => document.querySelectorAll("#board td.selected").length === 0);
  await page.click(td("g1")); await page.waitForSelector("#board td.selected");
  await page.click(td("e5")); await page.waitForFunction(() => document.querySelectorAll("#board td.selected").length === 0 && document.querySelectorAll("#board .move-hint").length === 0);
});

await test("premove: dipasang saat mesin berpikir, dijalankan setelah balasan mesin (urutan server: player, bot, player); klik asal membatalkan", async ({ page, reqs }) => {
  await begin(page, "fahri"); // Fahri berpikir ~2 dtk -> ada waktu memasang premove
  await page.click(td("e2")); await page.click(td("e4"));
  await waitMoves(page, reqs, 1);
  await page.click(td("a2")); await page.click(td("a4"));
  await page.waitForFunction(() => document.querySelectorAll("#board td.premove-square").length === 2);
  await page.click(td("a2")); // klik asal -> batal
  await page.waitForFunction(() => document.querySelectorAll("#board td.premove-square").length === 0);
  await page.click(td("g1")); await page.click(td("f3"));
  await page.waitForFunction(() => document.querySelectorAll("#board td.premove-square").length === 2);
  await waitMoves(page, reqs, 3, 20000);
  const m = moves(reqs).map((x) => x.body.mover + ":" + x.body.from + x.body.to);
  assert(m[0] === "player:e2e4" && m[1].startsWith("bot:") && m[2] === "player:g1f3", "urutan langkah: " + m.join(" "));
  await page.waitForFunction(() => document.querySelectorAll("#board td.premove-square").length === 0);
});

await test("riwayat: mundur/maju mengubah tampilan dan menolak langkah saat melihat riwayat", async ({ page, reqs }) => {
  await begin(page, "adit");
  await page.click(td("e2")); await page.click(td("e4")); await waitMoves(page, reqs, 2);
  await page.waitForFunction(() => !document.getElementById("navPrev").disabled);
  assert(await page.locator("#navNext").isDisabled(), "Maju nonaktif di posisi live");
  await page.click("#navPrev"); await page.click("#navPrev");
  await page.waitForFunction(() => document.getElementById("navPrev").disabled && !document.getElementById("navNext").disabled);
  assert((await page.locator(td("e4") + " .chess-piece").count()) === 0, "e4 kosong di posisi awal");
  const before = moves(reqs).length;
  await page.click(td("d2")); await page.click(td("d4")); await page.waitForTimeout(300);
  assert(moves(reqs).length === before, "tidak boleh melangkah saat melihat riwayat");
  await page.click("#navNext"); await page.click("#navNext");
  await page.waitForFunction(() => document.getElementById("navNext").disabled);
  assert((await page.locator(td("e4") + " .chess-piece").count()) === 1, "e4 terisi di posisi live");
});

await test("undo (dengan alat): kembali ke giliran pemain, sesi baru dari FEN posisi itu; tombol tersembunyi tanpa alat", async ({ page, reqs }) => {
  await begin(page, "adit", { tools: true });
  assert(await page.locator("#btnUndo").isVisible(), "undo tampil dengan alat");
  await page.click(td("e2")); await page.click(td("e4")); await waitMoves(page, reqs, 2);
  await page.waitForFunction(() => !document.getElementById("btnUndo").disabled);
  await page.click("#btnUndo");
  await page.waitForFunction(() => document.querySelectorAll("#board td.last-move").length === 0);
  const s = starts(reqs); assert(s.length === 2, "sesi baru dibuka: " + s.length);
  assert(s[1].body.startFen === START || s[1].body.fen === START || JSON.stringify(s[1].body).includes("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq"), "FEN hasil undo: " + JSON.stringify(s[1].body));
  assert((await page.locator(td("e2") + " .chess-piece").count()) === 1, "pion kembali ke e2");
});

await test("tanpa alat: tombol undo, FEN, dan status tersembunyi; class mode-challenge pada body", async ({ page }) => {
  await begin(page, "adit");
  assert(await page.locator("#btnUndo").isHidden(), "undo tersembunyi");
  assert(await page.evaluate(() => document.body.classList.contains("mode-challenge")), "mode-challenge aktif");
  assert(await page.evaluate(() => getComputedStyle(document.getElementById("fenSection")).display) === "none", "FEN tersembunyi");
});

await test("menyerah: konfirmasi -> resign ke server -> permainan baru", async ({ page, reqs, dialogs }) => {
  await begin(page, "adit");
  await page.click(td("e2")); await page.click(td("e4")); await waitMoves(page, reqs, 2);
  await page.click("#btnResign");
  await page.waitForFunction(() => true);
  const t0 = Date.now(); while (Date.now() - t0 < 6000 && starts(reqs).length < 2) await page.waitForTimeout(150);
  assert(dialogs.includes("Apakah Anda yakin?"), "konfirmasi tampil"); assert(reqs.some((r) => /\/resign$/.test(r.url)), "resign dikirim"); assert(starts(reqs).length === 2, "permainan baru dimulai");
});

await test("pengaturan: buka/tutup; ganti warna ke hitam membalik papan dan mesin membuka; tombol Keluar kembali ke Pilih Lawan lalu memilih karakter lain memulai sesi baru", async ({ page, reqs }) => {
  await begin(page, "adit");
  await page.click(".icon-btn"); await page.waitForFunction(() => document.getElementById("settingsModal").style.display === "flex");
  await page.selectOption("#StartPlayerSelect", "black");
  await page.click(".modal-close"); await page.waitForFunction(() => document.getElementById("settingsModal").style.display === "none");
  const t0 = Date.now(); while (Date.now() - t0 < 8000 && (starts(reqs).length < 2 || moves(reqs).length < 1)) await page.waitForTimeout(150);
  assert(starts(reqs)[1].body.playerColor === "b", "sesi baru sebagai hitam"); assert(moves(reqs)[0].body.mover === "bot", "mesin (putih) membuka");
  assert((await page.getAttribute('#board td[data-ui-x="0"][data-ui-y="0"]', "data-idx")) === "63", "papan terbalik untuk hitam (kiri-atas = h1)");
  assert((await page.locator("#CharacterSelect").count()) === 0, "dropdown karakter sudah tidak ada di pengaturan");
  await page.click(".icon-btn"); await page.click("#btnExitBot");
  await page.waitForFunction(() => !document.getElementById("opponent-select-screen").classList.contains("hidden"));
  assert(await page.locator("#mainContent").evaluate((e) => e.classList.contains("hidden")), "layar permainan tersembunyi setelah Keluar");
  assert(await page.locator("#settingsModal").evaluate((e) => e.style.display === "none"), "pengaturan tertutup setelah Keluar");
  await begin(page, "udin");
  const t1 = Date.now(); while (Date.now() - t1 < 6000 && starts(reqs).length < 3) await page.waitForTimeout(150);
  assert(starts(reqs)[2].body.character === "udin", "karakter baru"); assert((await page.textContent("#engineName")).trim() === "Udin", "nama lawan baru"); assert((await page.textContent("#botOpponentElo")).trim() === "1250", "Elo lawan baru");
});

await test("ganti mode via pengaturan meminta konfirmasi lalu memulai ulang; Fahri + dengan alat menampilkan waktu per gerakan", async ({ page, reqs, dialogs }) => {
  await begin(page, "fahri");
  await page.click(".icon-btn");
  assert(await page.locator("#timeRow").isHidden(), "waktu tersembunyi tanpa alat");
  await page.selectOption("#ModeSelect", "friendly");
  await page.waitForFunction(() => getComputedStyle(document.getElementById("timeRow")).display !== "none");
  assert(dialogs.includes("Apakah Anda yakin?"), "konfirmasi mode");
  const t0 = Date.now(); while (Date.now() - t0 < 6000 && starts(reqs).length < 2) await page.waitForTimeout(150);
  assert(starts(reqs)[1].body.mode === "friendly", "mode baru dikirim");
  await page.fill("#TimePerMove", "500"); assert((await page.inputValue("#TimePerMove")) === "500", "waktu bisa diubah");
});

await test("FEN (dengan alat): FEN rusak -> pesan, permainan tak berubah; FEN valid memulai dari posisi itu dengan pemain = sisi yang jalan", async ({ page, reqs }) => {
  await begin(page, "adit", { tools: true });
  await page.click(".icon-btn");
  assert((await page.inputValue("#FenTextBox")).startsWith("rnbqkbnr/pppppppp"), "FEN live ditampilkan");
  await page.fill("#FenTextBox", "ngawur"); await page.press("#FenTextBox", "Enter");
  await page.waitForFunction(() => document.getElementById("output").textContent.includes("FEN tidak valid"));
  assert(starts(reqs).length === 1, "tidak ada sesi baru untuk FEN rusak");
  const fen = "4k3/8/8/8/8/8/4P3/4K3 b - - 0 1";
  await page.fill("#FenTextBox", fen); await page.press("#FenTextBox", "Enter");
  const t0 = Date.now(); while (Date.now() - t0 < 5000 && starts(reqs).length < 2) await page.waitForTimeout(150);
  const s = starts(reqs)[1].body; assert(s.playerColor === "b", "pemain memegang hitam"); assert(JSON.stringify(s).includes(fen), "FEN terkirim: " + JSON.stringify(s));
});

await test("game over: dialog hasil, Tunggu menampilkan Ulasan, Ulasan membuka /gamereview dengan PGN (+FEN kustom), Permainan Baru", async ({ page, reqs }) => {
  await begin(page, "adit", { tools: true });
  await page.click(".icon-btn");
  const fen = "6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1";
  await page.fill("#FenTextBox", fen); await page.press("#FenTextBox", "Enter");
  await page.click(".modal-close"); await page.waitForTimeout(500);
  await page.click(td("a1")); await page.click(td("a8")); // Ra8#
  await page.waitForFunction(() => document.getElementById("gameOverModal").style.display === "flex");
  assert((await page.textContent("#gameOverMessage")).includes("Kamu mengalahkan Adit!"), "pesan menang: " + await page.textContent("#gameOverMessage"));
  await page.click("text=Tunggu"); await page.waitForFunction(() => document.getElementById("gameOverModal").style.display === "none");
  assert(await page.locator("#btnReview").isVisible() && await page.locator("#btnResign").isHidden(), "ulasan tampil, menyerah tersembunyi");
  await page.click("#btnReview");
  await page.waitForFunction(() => location.pathname === "/gamereview");
  const h = await page.evaluate(() => JSON.parse(sessionStorage.getItem("nusantarachess.reviewHandoff")));
  assert(h.source === "bot" && h.playerColor === "w" && h.pgn.includes('[SetUp "1"]') && h.pgn.includes("Ra8#") && h.pgn.includes('[Result "1-0"]'), "handoff PGN: " + JSON.stringify(h).slice(0, 200));
});

await test("game over -> Permainan Baru memulai sesi baru dan menutup dialog", async ({ page, reqs }) => {
  await begin(page, "adit", { tools: true });
  await page.click(".icon-btn"); await page.fill("#FenTextBox", "6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1"); await page.press("#FenTextBox", "Enter"); await page.click(".modal-close"); await page.waitForTimeout(500);
  await page.click(td("a1")); await page.click(td("a8"));
  await page.waitForFunction(() => document.getElementById("gameOverModal").style.display === "flex");
  const n = starts(reqs).length; await page.click("text=Permainan Baru");
  await page.waitForFunction(() => document.getElementById("gameOverModal").style.display === "none");
  const t0 = Date.now(); while (Date.now() - t0 < 5000 && starts(reqs).length <= n) await page.waitForTimeout(150);
  assert(starts(reqs).length === n + 1, "sesi baru dibuka");
});

const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
await test("lanjutkan sesi aktif: tombol dengan nama lawan; klik membuka permainan (posisi, karakter, mode, warna dari sesi) dan mesin menjawab", async ({ page, reqs }) => {
  await page.waitForFunction(() => !document.getElementById("opponent-resume-btn").classList.contains("hidden"));
  assert((await page.textContent("#opponent-resume-name")) === "Dimas", "nama di tombol");
  await page.click("#opponent-resume-btn");
  await page.waitForFunction(() => document.getElementById("opponent-select-screen").classList.contains("hidden"));
  assert((await page.textContent("#engineName")).trim() === "Dimas", "lawan sesi");
  await page.waitForFunction(() => document.querySelectorAll("#board .chess-piece").length === 32);
  assert((await page.locator(td("e4") + " .chess-piece").count()) === 1, "posisi setelah e4");
  const t0 = Date.now(); while (Date.now() - t0 < 12000 && moves(reqs).length < 1) await page.waitForTimeout(150);
  assert(moves(reqs).length >= 1 && moves(reqs)[0].body.mover === "bot", "mesin (hitam) menjawab setelah resume");
}, { activeMatch: { id: 77, character: "dimas", playerColor: "w", mode: "friendly", status: "active", uciHistory: ["e2e4"], sanHistory: ["e4"], fen: AFTER_E4 } });

await test("lanjutkan sesi rusak: tetap di layar pilih lawan", async ({ page }) => {
  await page.waitForFunction(() => !document.getElementById("opponent-resume-btn").classList.contains("hidden"));
  await page.click("#opponent-resume-btn"); await page.waitForTimeout(400);
  assert(!(await page.locator("#opponent-select-screen").evaluate((e) => e.classList.contains("hidden"))), "layar pilih lawan tetap tampil");
  assert(await page.locator("#mainContent").evaluate((e) => e.classList.contains("hidden")), "layar permainan tersembunyi");
}, { activeMatch: { id: 78, character: "adit", playerColor: "w", mode: "challenge", status: "active", uciHistory: ["e2e4"], sanHistory: ["e4"], fen: "bukan-fen" } });

await test("sesi aktif tanpa satu langkah pun tidak menampilkan tombol Lanjutkan", async ({ page }) => {
  await page.waitForTimeout(600);
  assert(await page.locator("#opponent-resume-btn").evaluate((e) => e.classList.contains("hidden")), "tombol Lanjutkan harus tersembunyi");
}, { activeMatch: { id: 79, character: "adit", playerColor: "w", mode: "challenge", status: "active", uciHistory: [], sanHistory: [], fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1" } });

await browser.close(); server.close();
console.log(failed ? "\n" + failed + " GAGAL" : "\nSemua lulus");
process.exit(failed ? 1 : 0);
