#!/usr/bin/env node
// Uji perilaku halaman yang sudah React murni: /library, /leaderboard, /lessons.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startStaticServer } from "./static-server.mjs";
import { installMockApi, makeUser } from "./mock-api.mjs";
import fs from "node:fs";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../..");
const { chromium } = createRequire(import.meta.url)("playwright");
const { server, port } = await startStaticServer(path.join(ROOT, "dist"));
const BASE = "http://localhost:" + port;
const browser = await chromium.launch();
let failed = 0;

async function open(loggedIn = true, user = makeUser()) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await installMockApi(ctx, { root: ROOT, loggedIn, user, calls: [] });
  await ctx.route(/unpkg\.com|cdnjs|googleapis|gstatic/, (r) => r.abort());
  await ctx.addInitScript((li) => { if (li) localStorage.setItem("nusantara_session_token", "tok"); }, loggedIn);
  const page = await ctx.newPage();
  const errors = [], urls = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => urls.push(r.url()));
  return { ctx, page, errors, urls };
}
async function test(name, fn, user) {
  const t = await open(name.includes("[tamu]") ? false : true, user);
  try { await fn(t); if (t.errors.length) throw new Error("pageerror: " + t.errors[0]); console.log("  PASS " + name); }
  catch (e) { failed++; console.log("  FAIL " + name + " -> " + String(e.message).split("\n")[0]); }
  await t.ctx.close();
}
const assert = (c, m) => { if (!c) throw new Error(m); };

await test("library: daftar game tampil, filter & pencarian memanggil API dengan parameter benar", async ({ page, urls }) => {
  await page.goto(BASE + "/library");
  await page.waitForFunction(() => document.querySelectorAll("#libraryList .gh-row").length === 4);
  assert(await page.locator("#authGateOverlay").isHidden(), "overlay harus tersembunyi setelah login");
  assert(await page.locator("#libraryLoadingMsg").isHidden(), "pesan loading harus hilang");
  await page.selectOption("#libraryCategoryFilter", "bot");
  await page.waitForFunction(() => document.getElementById("libraryList") !== null);
  await page.fill("#librarySearch", "abc");
  await page.waitForTimeout(700);
  assert(urls.some((u) => u.includes("/profile/games") && u.includes("category=bot")), "tidak ada request category=bot");
  assert(urls.some((u) => u.includes("/profile/games") && u.includes("search=abc")), "tidak ada request search=abc");
  assert((await page.getAttribute("#libraryList .gh-row-link", "href")).startsWith("/gamereview?savedGameId="), "href review salah");
});

await test("library [tamu]: tanpa sesi dialihkan ke beranda (?next=)", async ({ page }) => {
  await page.goto(BASE + "/library");
  await page.waitForFunction(() => location.pathname === "/" && location.search.includes("next=%2Flibrary"));
});

await test("leaderboard: baris tampil, peringkat sendiri di luar top, tab & pencarian bekerja", async ({ page, urls }) => {
  await page.goto(BASE + "/leaderboard");
  await page.waitForFunction(() => document.querySelectorAll("#leaderboardList a.leaderboard-row").length === 5);
  await page.waitForFunction(() => !document.getElementById("leaderboardMyRank").hidden);
  await page.click('.leaderboard-tab[data-cat="rapid"]');
  await page.waitForFunction(() => location.search === "?category=rapid" && document.querySelector('.leaderboard-tab.is-active').dataset.cat === "rapid");
  assert(urls.some((u) => u.includes("/leaderboard?category=rapid")), "kategori rapid tidak diminta");
  await page.fill("#leaderboardSearchInput", "Pem");
  await page.waitForFunction(() => document.querySelectorAll("#leaderboardSearchResults a.leaderboard-row").length === 1);
  await page.click("#leaderboardSearchResults a.leaderboard-row");
  await page.waitForFunction(() => location.pathname === "/profile/Pemain1");
});

await test("lessons: kartu tampil dan lesson selesai bercentang", async ({ page }) => {
  await page.goto(BASE + "/lessons");
  await page.waitForSelector("a.lesson-card");
  await page.waitForSelector("a.lesson-card .lesson-card-status.completed svg");
  assert((await page.locator(".lesson-card-status.completed").count()) === 1, "harus tepat satu lesson selesai");
  await page.click("a.lesson-card >> nth=1");
  await page.waitForFunction(() => /^\/lessons\/.+/.test(location.pathname));
});

await test("profile: hero, rating, game terbaru, dan tab grafik tampil", async ({ page }) => {
  await page.goto(BASE + "/profile");
  await page.waitForFunction(() => document.getElementById("profileNameHeading").textContent === "TesterNusantara");
  await page.waitForFunction(() => document.querySelectorAll("#recentGamesList .gh-row").length === 3);
  assert((await page.textContent("#ratingBlitz")) === "905", "rating blitz salah");
  assert((await page.textContent("#profileCountry")).includes("Indonesia"), "negara tidak tampil");
  await page.click('.profile-chart-tab[data-cat="rapid"]');
  await page.waitForSelector('.profile-chart-tab.is-active[data-cat="rapid"]');
  assert(await page.locator("#chartEmptyMsg").isVisible(), "pesan grafik kosong harus tampil");
});

await test("profile [tamu]: tanpa sesi dialihkan", async ({ page }) => {
  await page.goto(BASE + "/profile");
  await page.waitForFunction(() => location.pathname === "/" && location.search.includes("next=%2Fprofile"));
});

await test("profil publik: data diambil, judul diset; pemain tak ada -> pesan", async ({ page }) => {
  await page.goto(BASE + "/leaderboard");
  await page.waitForSelector("#leaderboardList a.leaderboard-row");
  await page.click("#leaderboardList a.leaderboard-row >> nth=0");
  await page.waitForFunction(() => document.getElementById("profileNameHeading") && document.getElementById("profileNameHeading").textContent === "Pemain1");
  await page.waitForFunction(() => document.title.startsWith("Pemain1"));
  await page.waitForFunction(() => document.querySelectorAll("#recentGamesList .gh-row").length === 1);
  await page.goto(BASE + "/profile/ghost");
  await page.waitForFunction(() => { const n = document.getElementById("profileNotFound"); return n && !n.hidden; });
});

const lessonDefs = JSON.parse(fs.readFileSync(path.join(ROOT, "server/data-seed/lessons.json"), "utf8"));
const { ChessGame } = createRequire(import.meta.url)(path.join(ROOT, "shared/chess-rules.js"));
const norm = (x) => String(x).replace(/[+#!?]/g, "");
function lessonMoves(lesson) {
  const g = ChessGame.fromFEN(lesson.fen);
  const all = [];
  for (let i = 0; i < 64; i++) for (const m of g.legalMovesFor(i)) { const a = g.clone(); a.applyMove(m); all.push({ m, san: g.moveToSANFull(m, a) }); }
  return { correct: all.find((x) => norm(x.san) === norm(lesson.correctSan)).m, wrong: all.find((x) => norm(x.san) !== norm(lesson.correctSan)).m };
}

await test("lesson detail: langkah salah -> papan reset; langkah benar -> selesai & progres disimpan", async ({ page, urls }) => {
  const lesson = lessonDefs.lessons[1];
  const { correct, wrong } = lessonMoves(lesson);
  const sq = (i) => '#lessonBoard [data-idx="' + i + '"]';
  await page.goto(BASE + "/lessons/" + lesson.id);
  await page.waitForFunction(() => document.querySelectorAll("#lessonBoard .lesson-square").length === 64);
  assert((await page.textContent("#lessonTitle")) === lesson.title, "judul salah");
  await page.click(sq(wrong.from)); await page.click(sq(wrong.to));
  await page.waitForSelector("#lessonExplainBox.is-visible.wrong");
  await page.waitForFunction(() => !document.getElementById("lessonBoard").classList.contains("is-locked"), null, { timeout: 4000 });
  await page.click(sq(correct.from)); await page.click(sq(correct.to));
  await page.waitForSelector("#lessonExplainBox.is-visible.correct");
  assert((await page.textContent("#lessonMoveHint")).includes("lesson selesai"), "hint selesai tidak tampil");
  await page.waitForTimeout(300);
  assert(urls.some((u) => u.includes("/lessons/") && u.endsWith("/complete")), "progres tidak dikirim");
});

await test("lesson detail: seret bidak (drag) menjawab dan menampilkan bidak hantu", async ({ page }) => {
  const lesson = lessonDefs.lessons[1];
  const { correct } = lessonMoves(lesson);
  const sq = (i) => '#lessonBoard [data-idx="' + i + '"]';
  await page.goto(BASE + "/lessons/" + lesson.id);
  await page.waitForFunction(() => document.querySelectorAll("#lessonBoard .lesson-square").length === 64);
  const a = await page.locator(sq(correct.from)).boundingBox();
  const b = await page.locator(sq(correct.to)).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 12, { steps: 3 });
  await page.waitForSelector(".lesson-drag-ghost");
  assert(await page.locator(sq(correct.from)).evaluate((e) => e.classList.contains("is-dragging")), "kotak asal harus is-dragging");
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
  await page.waitForSelector("#lessonExplainBox.is-visible.correct");
  assert((await page.locator(".lesson-drag-ghost").count()) === 0, "bidak hantu harus hilang setelah dilepas");
});

await test("lesson detail: keyboard (Enter pada bidak lalu tujuan) dan Esc membatalkan pilihan", async ({ page }) => {
  const lesson = lessonDefs.lessons[1];
  const { correct } = lessonMoves(lesson);
  const sq = (i) => '#lessonBoard [data-idx="' + i + '"]';
  await page.goto(BASE + "/lessons/" + lesson.id);
  await page.waitForFunction(() => document.querySelectorAll("#lessonBoard .lesson-square").length === 64);
  await page.focus(sq(correct.from));
  await page.keyboard.press("Enter");
  await page.waitForSelector(sq(correct.from) + ".is-selected");
  await page.keyboard.press("Escape");
  await page.waitForFunction((s) => !document.querySelector(s).classList.contains("is-selected"), sq(correct.from));
  await page.focus(sq(correct.from));
  await page.keyboard.press("Enter");
  await page.waitForSelector(sq(correct.to) + ".is-target");
  await page.focus(sq(correct.to));
  await page.keyboard.press("Enter");
  await page.waitForSelector("#lessonExplainBox.is-visible.correct");
});

await test("lesson detail: id tidak dikenal -> pesan galat dengan daftar id", async ({ page }) => {
  await page.goto(BASE + "/lessons/tidak-ada");
  await page.waitForFunction(() => document.body.textContent.includes("tidak ditemukan") && document.body.textContent.includes("ID lesson yang tersedia"));
});

await test("beranda [tamu]: landing, papan hero, modal masuk/daftar, bahasa, footer", async ({ page }) => {
  await page.goto(BASE + "/");
  await page.waitForFunction(() => document.querySelectorAll("#heroBoardGrid .hero-square").length === 64, null, { timeout: 8000 });
  assert(await page.locator("#auth-container").isHidden(), "modal harus tertutup di awal");
  await page.click("#heroCta");
  await page.waitForFunction(() => !document.getElementById("auth-container").classList.contains("hidden") && document.body.classList.contains("auth-modal-open"));
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.getElementById("auth-container").classList.contains("hidden") && !document.body.classList.contains("auth-modal-open"));
  await page.click("#landingHeaderCta");
  await page.click('.tab-btn[data-tab="register-form"]');
  await page.waitForFunction(() => document.getElementById("register-form").classList.contains("active") && document.querySelectorAll("#register-country option").length > 5);
  await page.fill("#register-username", "ab");
  await page.fill("#register-password", "secret1"); await page.fill("#register-password2", "secret1");
  await page.click('#register-form button[type="submit"]');
  await page.waitForFunction(() => document.getElementById("register-error").textContent.includes("3-20"));
  await page.click("#authModalCloseBtn");
  await page.click(".landing-header-actions .lang-btn");
  await page.waitForFunction(() => document.querySelectorAll(".landing-header-actions .lang-menu-item").length === 2 && !document.querySelector(".landing-header-actions .lang-menu").hidden);
  await page.keyboard.press("Escape");
  await page.click('[data-legal="legal-faq"]');
  await page.waitForFunction(() => document.getElementById("legal-faq").open);
  await page.click("#legal-faq .legal-close");
  await page.waitForFunction(() => !document.getElementById("legal-faq").open);
});

await test("beranda [tamu]: login membuka dasbor dan menyembunyikan landing", async ({ page }) => {
  await page.goto(BASE + "/");
  await page.click("#landingHeaderCta");
  await page.fill("#login-username", "TesterNusantara"); await page.fill("#login-password", "secret1");
  await page.click('#login-form button[type="submit"]');
  await page.waitForFunction(() => !document.getElementById("menu-container").classList.contains("hidden"));
  assert(await page.locator("#landing-view").isHidden(), "landing harus tersembunyi");
  assert((await page.textContent("#menu-username")) === "TesterNusantara", "nama salah");
  assert((await page.textContent("#home-elo-blitz")) === "905", "rating blitz salah");
});

await test("beranda [tamu]: tombol Main sebagai Tamu -> dasbor tanpa rating", async ({ page, urls }) => {
  await page.goto(BASE + "/");
  await page.click("#landingHeaderCta");
  await page.click("#guestModeBtn");
  await page.waitForFunction(() => !document.getElementById("menu-container").classList.contains("hidden"));
  assert(urls.some((u) => u.includes("/auth/guest")), "tidak memanggil /auth/guest");
});

await test("beranda: sesi tersimpan -> dasbor langsung, widget terisi", async ({ page }) => {
  await page.goto(BASE + "/");
  await page.waitForFunction(() => !document.getElementById("menu-container").classList.contains("hidden"));
  await page.waitForFunction(() => document.querySelectorAll("#homeRecentGamesList .gh-row").length === 3);
  await page.waitForFunction(() => /\d+ \/ \d+/.test(document.getElementById("homeLessonsCount").textContent));
  assert((await page.textContent("#homePuzzleRating")) === "1180", "rating puzzle salah");
  assert((await page.textContent("#homePuzzleRecord")).includes("33 terpecahkan dari 40"), "rekor puzzle salah");
  assert((await page.textContent("#homeStatsRapid")) === "12", "statistik rapid salah");
});

await test("beranda: pilih level (belum memilih) -> modal level, kartu & tombol konfirmasi", async ({ page }) => {
  await page.goto(BASE + "/");
  await page.waitForFunction(() => !document.getElementById("level-select-view").classList.contains("hidden"));
  assert((await page.textContent("#confirm-level-btn")) === "Pilih level dulu", "teks awal salah");
  await page.click('.difficulty-card[data-base="1400"]');
  await page.waitForFunction(() => document.getElementById("confirm-level-btn").textContent === "Mulai sebagai Menengah (Rating 1400)" && !document.getElementById("confirm-level-btn").disabled);
  await page.click('.difficulty-card[data-base="2700"]');
  await page.waitForFunction(() => !document.getElementById("level-password-prompt").classList.contains("hidden") && document.getElementById("confirm-level-btn").textContent === "Verifikasi password dulu");
  assert(await page.locator("#verify-level-btn").isDisabled(), "tombol verifikasi harus nonaktif tanpa kode");
  await page.fill("#level-password-input", "KODE");
  await page.waitForFunction(() => !document.getElementById("verify-level-btn").disabled);
}, makeUser({ levelChosen: false }));

await test("shell navigasi: sidebar, bottombar, aktif per rute, ciutkan, drawer", async ({ page }) => {
  await page.goto(BASE + "/leaderboard");
  await page.waitForFunction(() => document.querySelectorAll(".site-sidebar-link").length === 9);
  assert((await page.textContent(".site-sidebar-link.is-current")).trim() === "Leaderboard", "menu aktif salah");
  assert((await page.locator(".site-bottombar-link").count()) === 4, "bottombar harus 4 tautan");
  assert((await page.textContent(".site-account-name")) === "TesterNusantara", "nama akun salah");
  await page.click('.site-sidebar-link[href="/lessons"]');
  await page.waitForFunction(() => location.pathname === "/lessons" && document.querySelector(".site-sidebar-link.is-current").textContent.trim() === "Lesson");
  assert((await page.locator(".site-shell").count()) === 1, "shell harus tunggal antar halaman");
  await page.click("#siteSidebarToggleBtn");
  await page.waitForFunction(() => document.querySelector(".site-shell").classList.contains("is-sidebar-collapsed") && localStorage.getItem("nusantarachess_sidebar_collapsed") === "1");
  await page.setViewportSize({ width: 390, height: 800 });
  await page.click("#siteNavMoreBtn");
  await page.waitForFunction(() => document.getElementById("siteNavOverlay").classList.contains("is-open") && document.getElementById("siteNavMoreBtn").getAttribute("aria-expanded") === "true");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.getElementById("siteNavOverlay").classList.contains("is-open"));
  await page.click("#siteNavAccountBtn");
  await page.click('.site-drawer-link[href="/leaderboard"]');
  await page.waitForFunction(() => location.pathname === "/leaderboard" && !document.getElementById("siteNavOverlay").classList.contains("is-open"));
});

await test("shell navigasi: /puzzles memakai jembatan global yang sama", async ({ page }) => {
  await page.goto(BASE + "/puzzles");
  await page.waitForFunction(() => document.querySelectorAll(".site-sidebar-link").length === 9, null, { timeout: 15000 });
  assert((await page.textContent(".site-sidebar-link.is-current")).trim() === "Puzzle", "menu aktif salah di /puzzles");
  assert(await page.evaluate(() => typeof window.NusantaraChess.renderProfileAvatar === "function" && typeof window.NusantaraChess.navIconSvg === "function" && window.NusantaraChess.navIconSvg("/play").includes("<svg")), "helper global legacy hilang");
});

await test("shell navigasi: akun tamu -> nama 'Tamu', ajakan daftar, dan keluar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 }); // drawer hanya ada di layar < 900px
  await page.goto(BASE + "/leaderboard");
  await page.waitForSelector(".site-account-name", { state: "attached" });
  assert((await page.textContent(".site-account-name")) === "Tamu", "nama tamu salah");
  await page.click("#siteNavAccountBtn");
  assert(await page.locator("#siteNavDrawerGuestHint").isVisible(), "ajakan daftar harus tampil untuk tamu");
  assert((await page.getAttribute("#siteNavDrawerGuestHint", "href")).includes("next=%2Fleaderboard"), "next harus mengikuti halaman aktif");
  await page.click("#siteNavLogoutBtn");
  await page.waitForFunction(() => location.pathname === "/" && !localStorage.getItem("nusantara_session_token"));
}, makeUser({ isGuest: true, username: "Tamu83920481" }));

await test("shell navigasi: beranda menaruh pemilih bahasa di topbar hanya saat dasbor", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(BASE + "/");
  await page.waitForSelector(".site-topbar-actions .site-topbar-lang .lang-btn");
  await page.click("#siteNavAccountBtn");
  await page.click('.site-drawer-link[href="/leaderboard"]');
  await page.waitForFunction(() => location.pathname === "/leaderboard" && !document.querySelector(".site-topbar-lang"));
});

await browser.close(); server.close();
console.log(failed ? "\n" + failed + " GAGAL" : "\nSemua lulus");
process.exit(failed ? 1 : 0);
