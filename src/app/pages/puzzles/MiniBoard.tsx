import { getChessCtor } from "../../lib/review/chess-js";
import { FILES, pieceKey } from "../../lib/puzzles/types";
import type { Color } from "../../lib/puzzles/types";
import { puzzlePieces } from "./pieces";

interface Props {
  fen: string;
  flipped?: boolean;
  variant: "grid" | "list";
}

/** Papan mini untuk daftar hasil (kotak .review-mini-square / .mini-sq). */
export function MiniBoard({ fen, flipped = false, variant }: Props) {
  let game;
  try {
    game = new (getChessCtor())(fen);
  } catch {
    return null;
  }
  const pieces = puzzlePieces();
  const cells = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const aRow = flipped ? 7 - row : row;
      const aCol = flipped ? 7 - col : col;
      const p = game.get(FILES[aCol] + (8 - aRow));
      const color = (aRow + aCol) % 2 === 0 ? "light" : "dark";
      cells.push(
        <div key={row * 8 + col} className={(variant === "grid" ? "review-mini-square " : "mini-sq ") + color} dangerouslySetInnerHTML={{ __html: p ? pieces[pieceKey({ color: p.color as Color, type: p.type })] || "" : "" }} />
      );
    }
  }
  return <div className={variant === "grid" ? "review-mini-board" : "review-list-mini-board"}>{cells}</div>;
}
