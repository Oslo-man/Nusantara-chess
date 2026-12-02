import type { ChessGameLike, ChessMove, GameOver } from "../runtime";

const FILES = "abcdefgh";

/** Indeks 0..63 (0 = a8, 63 = h1) -> "e4". */
export function squareName(idx: number): string {
  return FILES[idx % 8] + (8 - Math.floor(idx / 8));
}

/** "e4" -> indeks, atau -1 bila tidak valid. */
export function squareIndex(name: string): number {
  if (!/^[a-h][1-8]$/.test(name)) return -1;
  return (8 - parseInt(name[1], 10)) * 8 + (name.charCodeAt(0) - 97);
}

export function moveToUci(move: ChessMove): string {
  return squareName(move.from) + squareName(move.to) + (move.promotion ? move.promotion.toLowerCase() : "");
}

/** Cari langkah legal untuk string UCI ("e2e4", "e7e8q"); null bila ilegal atau format salah. */
export function findMoveByUci(game: ChessGameLike, uci: string): ChessMove | null {
  const m = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci);
  if (!m) return null;
  const from = squareIndex(m[1]);
  const to = squareIndex(m[2]);
  const promo = m[3] || "";
  return (
    game
      .legalMovesFor(from)
      .find((mv) => mv.to === to && (mv.promotion ? mv.promotion.toLowerCase() : "") === promo) || null
  );
}

/** Status akhir permainan menurut aturan dasar (skak mat, pat, 50 langkah, materi tak cukup). */
export function gameStatus(game: ChessGameLike): GameOver {
  return game.gameOverReason();
}

/** Bagian posisi pada FEN yang menentukan pengulangan (tanpa penghitung langkah). */
export function positionKey(fen: string): string {
  return fen.split(" ").slice(0, 4).join(" ");
}

/** Berapa kali posisi `fen` muncul dalam daftar FEN riwayat (termasuk dirinya bila ada di daftar). */
export function repetitionCount(historyFens: readonly string[], fen: string): number {
  const key = positionKey(fen);
  return historyFens.reduce((n, f) => (positionKey(f) === key ? n + 1 : n), 0);
}
