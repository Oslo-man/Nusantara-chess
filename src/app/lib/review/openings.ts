/** Buku pembukaan ringkas (urutan SAN -> nama). Dipakai untuk label "Buku" dan nama pembukaan. */
export const OPENINGS: ReadonlyArray<readonly [string, string]> = [
  ["e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7", "Ruy Lopez: Closed"],
  ["e4 e5 Nf3 Nc6 Bb5 a6 Ba4", "Ruy Lopez: Morphy Defense"],
  ["e4 e5 Nf3 Nc6 Bb5 a6 Bxc6", "Ruy Lopez: Exchange Variation"],
  ["e4 e5 Nf3 Nc6 Bb5 Nf6", "Ruy Lopez: Berlin Defense"],
  ["e4 e5 Nf3 Nc6 Bb5", "Ruy Lopez"],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5 b4", "Italian: Evans Gambit"],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5", "Italian: Giuoco Piano"],
  ["e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5", "Italian: Fried Liver Attack"],
  ["e4 e5 Nf3 Nc6 Bc4 Nf6", "Italian: Two Knights Defense"],
  ["e4 e5 Nf3 Nc6 Bc4", "Italian Game"],
  ["e4 e5 Nf3 Nc6 d4 exd4 Nxd4", "Scotch Game"],
  ["e4 e5 Nf3 Nc6 d4", "Scotch Game"],
  ["e4 e5 Nf3 Nc6 Nc3 Nf6", "Four Knights Game"],
  ["e4 e5 Nf3 Nf6", "Petrov Defense"],
  ["e4 e5 Nf3 d6", "Philidor Defense"],
  ["e4 e5 Bc4", "Bishop's Opening"],
  ["e4 e5 Nc3", "Vienna Game"],
  ["e4 e5 f4", "King's Gambit"],
  ["e4 e5 d4 exd4 Qxd4", "Center Game"],
  ["e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6", "Sicilian: Najdorf"],
  ["e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6", "Sicilian: Dragon"],
  ["e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6", "Sicilian: Accelerated Dragon"],
  ["e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5", "Sicilian: Sveshnikov"],
  ["e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6", "Sicilian: Kan"],
  ["e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6", "Sicilian: Taimanov"],
  ["e4 c5 Nf3 d6", "Sicilian Defense"],
  ["e4 c5 Nf3 Nc6", "Sicilian Defense"],
  ["e4 c5 Nf3 e6", "Sicilian Defense"],
  ["e4 c5 c3", "Sicilian: Alapin"],
  ["e4 c5 Nc3", "Sicilian: Closed"],
  ["e4 c5 d4 cxd4 c3", "Sicilian: Smith-Morra Gambit"],
  ["e4 c5", "Sicilian Defense"],
  ["e4 e6 d4 d5 Nc3 Bb4", "French: Winawer"],
  ["e4 e6 d4 d5 Nc3 Nf6", "French: Classical"],
  ["e4 e6 d4 d5 e5", "French: Advance"],
  ["e4 e6 d4 d5 exd5", "French: Exchange"],
  ["e4 e6 d4 d5 Nd2", "French: Tarrasch"],
  ["e4 e6", "French Defense"],
  ["e4 c6 d4 d5 e5", "Caro-Kann: Advance"],
  ["e4 c6 d4 d5 exd5", "Caro-Kann: Exchange"],
  ["e4 c6 d4 d5 Nc3 dxe4 Nxe4", "Caro-Kann: Classical"],
  ["e4 c6", "Caro-Kann Defense"],
  ["e4 d5 exd5 Qxd5", "Scandinavian Defense"],
  ["e4 d5", "Scandinavian Defense"],
  ["e4 Nf6", "Alekhine Defense"],
  ["e4 d6 d4 Nf6", "Pirc Defense"],
  ["e4 d6", "Pirc Defense"],
  ["e4 g6", "Modern Defense"],
  ["d4 d5 c4 e6 Nc3 Nf6", "Queen's Gambit Declined"],
  ["d4 d5 c4 e6", "Queen's Gambit Declined"],
  ["d4 d5 c4 dxc4", "Queen's Gambit Accepted"],
  ["d4 d5 c4 c6", "Slav Defense"],
  ["d4 d5 c4", "Queen's Gambit"],
  ["d4 Nf6 c4 e6 Nc3 Bb4", "Nimzo-Indian Defense"],
  ["d4 Nf6 c4 e6 Nf3 b6", "Queen's Indian Defense"],
  ["d4 Nf6 c4 e6 g3", "Catalan Opening"],
  ["d4 Nf6 c4 g6 Nc3 d5", "Grünfeld Defense"],
  ["d4 Nf6 c4 g6", "King's Indian Defense"],
  ["d4 Nf6 c4 c5 d5 b5", "Benko Gambit"],
  ["d4 Nf6 c4 c5 d5 e6", "Benoni Defense"],
  ["d4 f5", "Dutch Defense"],
  ["d4 Nf6 Bg5", "Trompowsky Attack"],
  ["d4 d5 Bf4", "London System"],
  ["d4 Nf6 Nf3 d5 Bf4", "London System"],
  ["d4 Nf6 Nf3 g6 Bf4", "London System"],
  ["d4 Nf6 Nf3 e6 Bf4", "London System"],
  ["d4 d5 Nf3 Nf6 e3 e6 Bd3", "Colle System"],
  ["d4 d5 e4", "Blackmar-Diemer Gambit"],
  ["d4 d5", "Queen's Pawn Game"],
  ["d4 Nf6", "Indian Game"],
  ["c4 e5", "English: Reversed Sicilian"],
  ["c4 c5", "English: Symmetrical"],
  ["c4", "English Opening"],
  ["Nf3 d5 g3", "King's Indian Attack"],
  ["Nf3 d5 c4", "Réti Opening"],
  ["Nf3", "Réti Opening"],
  ["b3", "Nimzo-Larsen Attack"],
  ["f4", "Bird's Opening"],
  ["g3", "King's Fianchetto Opening"],
  ["b4", "Polish Opening"],
  ["e4", "King's Pawn Opening"],
  ["d4", "Queen's Pawn Opening"]
];

/** Pembukaan terpanjang yang cocok dengan awal daftar SAN. */
export function detectOpening(sans: string[]): { name: string; plies: number } | null {
  let best: { name: string; plies: number } | null = null;
  for (const [line, name] of OPENINGS) {
    const toks = line.split(" ");
    if (toks.length > sans.length) continue;
    if (toks.every((t, i) => t === sans[i])) {
      if (!best || toks.length > best.plies) best = { name, plies: toks.length };
    }
  }
  return best;
}

/** Apakah urutan SAN ini masih berupa awalan dari satu garis buku (tidak berlaku untuk posisi awal kustom). */
export function isBookLine(sans: string[], customStart: boolean): boolean {
  if (!sans || !sans.length || customStart) return false;
  const norm = sans.map((s) => String(s || "").replace(/[+#]/g, ""));
  for (const [line] of OPENINGS) {
    const toks = line.split(" ");
    if (toks.length < norm.length) continue;
    let same = true;
    for (let i = 0; i < norm.length; i++) {
      if (toks[i] !== norm[i]) {
        same = false;
        break;
      }
    }
    if (same) return true;
  }
  return false;
}

export interface GameMeta {
  opening: string | null;
  eco: string | null;
  bookPlies: number;
  white: string | null;
  black: string | null;
  result: string | null;
  whiteElo: string | null;
  blackElo: string | null;
  date: string | null;
}

export const emptyMeta = (): GameMeta => ({ opening: null, eco: null, bookPlies: 0, white: null, black: null, result: null, whiteElo: null, blackElo: null, date: null });

/** Metadata permainan dari header PGN (+ pembukaan terdeteksi dari langkah). */
export function extractGameMeta(header: Record<string, string>, sans: string[]): GameMeta {
  const meta = emptyMeta();
  if (header.White && header.White !== "?") meta.white = header.White;
  if (header.Black && header.Black !== "?") meta.black = header.Black;
  if (header.Result && header.Result !== "*") meta.result = header.Result;
  if (header.WhiteElo && header.WhiteElo !== "?") meta.whiteElo = header.WhiteElo;
  if (header.BlackElo && header.BlackElo !== "?") meta.blackElo = header.BlackElo;
  if (header.Date && header.Date !== "????.??.??" && header.Date !== "?") meta.date = header.Date;
  if (header.ECO) meta.eco = header.ECO;
  if (header.Opening && header.Opening !== "?") meta.opening = header.Opening;
  if (!meta.opening && header.ECOUrl) {
    const u = header.ECOUrl.match(/chess\.com\/openings\/([^/?#\s]+)/i);
    if (u) {
      const toks = decodeURIComponent(u[1]).split("-");
      const words: string[] = [];
      for (const t of toks) {
        if (/^\d/.test(t)) break;
        words.push(t);
      }
      if (words.length) meta.opening = words.join(" ");
    }
  }
  const hit = sans && sans.length ? detectOpening(sans) : null;
  if (hit) {
    meta.bookPlies = hit.plies;
    if (!meta.opening) meta.opening = hit.name;
  }
  return meta;
}
