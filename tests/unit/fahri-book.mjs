// Jalankan: node tests/unit/fahri-book.mjs
// Menguji buku pembukaan Fahri (public/vendor/chess-engines/fahriengine.js) dengan worker tiruan.
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../public/vendor/chess-engines");
const code = fs.readFileSync(path.join(DIR, "fahriengine.js"), "utf8");
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -";

function makeWorker() {
  const out = [];
  const ctx = { out, alert(m) { throw new Error("alert: " + m); } };
  ctx.self = ctx;
  ctx.postMessage = (m) => out.push(m);
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  const send = (m) => ctx.self.onmessage({ data: m });
  return { ctx, out, send, book: () => vm.runInContext("FAHRI_BOOK", ctx) };
}

// 1. Semua baris buku legal, dimulai dari posisi awal.
{
  const w = makeWorker();
  const book = w.book();
  assert.ok(book.length >= 90, "buku harus berisi banyak pembukaan, ada " + book.length);
  for (const line of book) {
    const w2 = makeWorker();
    w2.send("position " + START);
    for (const mv of line.split(" ")) w2.send(mv); // GetMoveFromString melempar bila ilegal
  }
  console.log("ok: " + book.length + " baris buku legal");
}

// 2. Fahri putih: langkah pertama datang seketika dari buku (tanpa 'pv').
{
  const w = makeWorker();
  w.send("position " + START);
  const t0 = Date.now();
  w.send("search 2000");
  assert.ok(Date.now() - t0 < 100, "langkah buku harus instan");
  assert.equal(w.out.length, 1);
  assert.match(w.out[0], /^[a-h][1-8][a-h][1-8]$/);
  assert.ok(!w.out.some((m) => String(m).startsWith("pv")), "tidak boleh ada pencarian");
  console.log("ok: Fahri putih langsung main " + w.out[0]);
}

// 3. Fahri hitam: lawan 1.e4, Fahri membalas dari buku; lanjut beberapa langkah.
{
  const w = makeWorker();
  w.send("position " + START);
  w.send("e2e4");
  w.send("search 2000");
  assert.equal(w.out.length, 1);
  assert.ok(!String(w.out[0]).startsWith("pv"));
  const reply = w.out[0];
  let bookMoves = 1;
  // lanjutkan dengan langkah "pertama" yang tersedia di buku untuk jalur ini
  const hist = ["e2e4", reply];
  for (let i = 0; i < 4; i++) {
    const nxt = w.book().find((l) => l.startsWith(hist.join(" ") + " "));
    if (!nxt) break;
    const mv = nxt.split(" ")[hist.length];
    w.send(mv); hist.push(mv);
    const before = w.out.length;
    w.send("search 2000");
    const got = w.out.slice(before);
    if (got.length === 1 && !String(got[0]).startsWith("pv")) { bookMoves++; hist.push(got[0]); } else break;
  }
  assert.ok(bookMoves >= 2, "harus bertahan di buku minimal 2 langkah");
  console.log("ok: Fahri hitam mengikuti buku " + bookMoves + " langkah: " + hist.join(" "));
}

// 4. Keluar dari buku -> pindah ke pencarian biasa (ada 'pv', ada langkah legal).
{
  const w = makeWorker();
  w.send("position " + START);
  w.send("a2a3"); // tidak ada di buku
  w.send("search 200");
  assert.ok(w.out.some((m) => String(m).startsWith("pv")), "harus memakai pencarian biasa");
  assert.match(w.out[w.out.length - 1], /^[a-h][1-8][a-h][1-8][qrbn]?$/);
  console.log("ok: di luar buku Fahri berpikir seperti biasa");
}

// 5. Posisi bukan awal (game dilanjutkan) -> buku mati.
{
  const w = makeWorker();
  w.send("position rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -");
  w.send("search 200");
  assert.ok(w.out.some((m) => String(m).startsWith("pv")), "posisi tengah game tidak memakai buku");
  console.log("ok: posisi non-awal tidak memakai buku");
}

console.log("semua tes buku Fahri lulus");
