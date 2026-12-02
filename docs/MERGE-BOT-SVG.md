# Penggabungan: nusantarachess-bot-svg-icon-update -> nusantarachess-services

Basis = `nusantarachess-services` (React murni). Dari `bot-svg-icon-update` hanya diambil perubahan barunya
(29 berkas bertanggal 10 Nov), ditulis ulang ke gaya React murni (tanpa `src/features`, tanpa `callGlobal`).

## Yang dibawa
- Avatar bot SVG: `public/images/{adit,agus,asep,dimas,fahri,ilham,josep,udin}.svg`; `shared/bot-roster.json` (+ salinan server) tanpa `image` lama, gambar = `images/<id>.svg`; `CharacterCard`, `bot-data.ts` (cadangan siluet bila gambar gagal dimuat).
- Mesin: buku pembukaan Fahri (`fahriengine.js`), aturan pembukaan Ilham (`ilham-uci.js`: putih e4, hitam jawab d4 dengan d6), `ilham-engine.js` v2_2. Tes: `test:fahri` (baru), `test:ilham`.
- Layar permainan bot: baris lawan/pemain bergaya halaman Play, "Nama (Elo)", gelar, bendera, nama + bendera + Elo Rapid pemain (`BotGameArea`, CSS `01-base-header.css`).
- Pengaturan: dropdown karakter diganti tombol **Keluar** -> kembali ke Pilih Lawan (`BotGameController.leave()`); Lanjutkan Permainan dimuat ulang setelah langkah terakhir terkirim. Sesi tanpa langkah tidak ditawarkan untuk dilanjutkan; nama di tombol tanpa Elo.
- Pilih Lawan: subjudul dihapus. Home: ikon kategori 16 -> 20 px.

## Tidak dibawa (bukan perubahan baru / sudah lebih baik di services)
Struktur `src/features`, `shared/*.ts` lama, tipe server yang lebih longgar, `tsconfig/*` per-fitur, konfigurasi build lama.
Berkas yang hanya ada di bot-svg (`server/api/index.ts`, `server/vercel.json`, `server/data-seed/*`, `keygeneratora1b2/vercel.json`) tidak diubah/ditambahkan; salin manual bila dibutuhkan untuk deploy.

## Verifikasi
Lulus: `test:bot-roster`, `test:fahri`, `test:ilham`, `bot-game.test.mjs` (21 kasus termasuk `leave`), tipe (app.json, stub React): tanpa galat baru.
Belum dijalankan (butuh `npm install`/Chromium): `build`, `test:bot` (e2e sudah disesuaikan), `test:e2e`.
