import type { ChessJs, JsMove } from "../review/chess-js";

const PIECE_NAMES: Record<string, string> = {
  king: "k", k: "k",
  queen: "q", q: "q",
  rook: "r", r: "r",
  bishop: "b", b: "b",
  knight: "n", n: "n",
  pawn: "p", p: "p"
};

/**
 * Terjemahkan teks ketikan pemain menjadi langkah pada `game` (langkah langsung dimainkan).
 * Mendukung rokade (o-o / castle), UCI (e2e4), "knight f3", SAN longgar, dan langkah pion tunggal ("e4").
 * Mengembalikan langkah chess.js atau null bila tak valid.
 */
export function parseMoveInput(game: ChessJs, input: string): JsMove | null {
  if (!input) return null;
  let text = input.trim().toLowerCase();
  text = text.replace(/takes|captures|x|:/g, "");
  text = text.replace(/\s+/g, " ").trim();

  if (["o-o", "0-0", "castle short", "castle", "kingside", "short"].includes(text)) return game.move("O-O");
  if (["o-o-o", "0-0-0", "castle long", "queenside", "long"].includes(text)) return game.move("O-O-O");

  const uci = text.match(/^([a-h][1-8])([a-h][1-8])([qrbn])?$/);
  if (uci) {
    const move = game.move({ from: uci[1], to: uci[2], promotion: uci[3] });
    if (move) return move;
  }

  const named = text.match(/^(\w+)\s+([a-h][1-8])([qrbn])?$/);
  if (named) {
    const pieceType = PIECE_NAMES[named[1]];
    if (pieceType) {
      const match = game.moves({ verbose: true }).find((m) => m.piece === pieceType && m.to === named[2]);
      if (match) {
        const move = game.move({ from: match.from, to: match.to, promotion: named[3] || match.promotion });
        if (move) return move;
      }
    }
  }

  const san = input.trim().replace(/^K/i, "K").replace(/[:]/g, "x");
  try {
    const move = game.move(san, { sloppy: true });
    if (move) return move;
  } catch {
    /* lanjut ke langkah pion */
  }

  const pawn = text.match(/^([a-h][1-8])$/);
  if (pawn) {
    const pawnMove = game.moves({ verbose: true }).find((m) => m.piece === "p" && m.to === pawn[1]);
    if (pawnMove) {
      const move = game.move({ from: pawnMove.from, to: pawnMove.to, promotion: "q" });
      if (move) return move;
    }
  }
  return null;
}
