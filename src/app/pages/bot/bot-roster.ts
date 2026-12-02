// Sumber tunggal daftar bot untuk halaman Pilih Lawan (kartu + dropdown pengaturan).
// Urutan tampilan DIHITUNG OTOMATIS dari Elo (rendah -> tinggi): ubah angka `elo` di shared/bot-roster.json
// dan urutan kartu/dropdown ikut menyesuaikan, tidak perlu memindahkan baris apa pun.
//
// Data bot ada di shared/bot-roster.json (lihat `_catatan` di sana). Udin memakai mesin salinan Dimas (udin.js)
// dengan kedalaman 2; Ilham memakai mesin dari mesin_catur_agresif_taktikal_v2_2.html (ilham.js -> ilham-uci.js -> ilham-engine.js).
// Gambar bot: public/images/<image || id>.svg.

import roster from "../../../../shared/bot-roster.json";

export interface BotInfo {
  id: string;
  name: string;
  elo: number;
  image?: string;
}

// Daftar bot dibaca dari shared/bot-roster.json (juga dipakai server). Ubah di sana, bukan di sini.
const BOTS: BotInfo[] = roster.bots as BotInfo[];

// Urut Elo naik; jika Elo sama, urutan awal di BOTS dipertahankan (sort stabil).
export const SORTED_BOTS: BotInfo[] = BOTS
  .map((bot, index) => ({ bot, index }))
  .sort((a, b) => a.bot.elo - b.bot.elo || a.index - b.index)
  .map(({ bot }) => bot);

// Jumlah kartu di baris pertama; sisanya masuk ke baris "Bot lain" (tata letak dua baris tetap sama).
export const FIRST_ROW_SIZE = 4;
