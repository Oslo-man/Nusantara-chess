import { useEffect, useState } from "react";
import type { MutableRefObject } from "react";
import { createPortal } from "react-dom";
import { useBoardInteraction } from "../../components/chess/useBoardInteraction";
import type { ChessMove } from "../../lib/runtime";
import { FILES, pieceKey, squareName } from "../../lib/puzzles/types";
import type { Board64, Color, PieceAnim, SquareMark } from "../../lib/puzzles/types";
import { boardPieces, puzzlePieces } from "./pieces";

const PIECE_SCALE = 0.85;
const DRAG_SCALE = 0.9;
const sqIdx = (sq: string): number => (8 - parseInt(sq[1], 10)) * 8 + (sq.charCodeAt(0) - 97);

interface Props {
  id: string;
  className?: string;
  board: Board64;
  orientation: Color;
  lastMove: SquareMark | null;
  hintSquare?: string | null;
  anim: PieceAnim | null;
  /** warna yang boleh digerakkan; null = papan tak bisa disentuh */
  movableColor: Color | null;
  legalTargets: (from: string) => Array<{ to: string; promotion?: string; capture: boolean }>;
  onMove: (from: string, to: string) => void;
  elRef: MutableRefObject<HTMLDivElement | null>;
}

function AnimatedPiece({ anim, board, flipped }: { anim: PieceAnim; board: HTMLDivElement; flipped: boolean }) {
  const [atEnd, setAtEnd] = useState(false);
  useEffect(() => {
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setAtEnd(true));
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, []);
  const rect = board.getBoundingClientRect();
  const size = rect.width / 8;
  const pos = (sq: string) => {
    const f = sq.charCodeAt(0) - 97;
    const r = parseInt(sq[1], 10) - 1;
    return { left: rect.left + (flipped ? 7 - f : f) * size, top: rect.top + (flipped ? r : 7 - r) * size };
  };
  const p = pos(atEnd ? anim.to : anim.from);
  const pieceSize = size * PIECE_SCALE;
  const offset = (size - pieceSize) / 2;
  return createPortal(
    <div
      className="animated-piece"
      style={{ width: pieceSize, height: pieceSize, left: p.left + offset, top: p.top + offset, transitionDuration: anim.duration + "ms" }}
      dangerouslySetInnerHTML={{ __html: puzzlePieces()[anim.pieceKey] || "" }}
    />,
    document.body
  );
}

/** Papan puzzle (markup & class sama dengan versi lama: .board > .square[data-square]). Tidak tahu aturan catur. */
export function PuzzleBoard({ id, className = "", board, orientation, lastMove, hintSquare, anim, movableColor, legalTargets, onMove, elRef }: Props) {
  const flipped = orientation === "b";
  const pieces = boardPieces();
  const ghostPieces = puzzlePieces();
  const interaction = useBoardInteraction({
    enabled: movableColor !== null,
    pieceAt: (idx) => board[idx],
    canPick: (idx) => !!movableColor && !!board[idx] && board[idx]!.color === movableColor,
    legalMovesFrom: (idx): ChessMove[] =>
      legalTargets(squareName(idx)).map((t) => ({ from: idx, to: sqIdx(t.to), capture: t.capture, promotion: t.promotion })),
    onMove: (m) => onMove(squareName(m.from), squareName(m.to)),
    squareSelector: ".square",
    toggleOnReselect: true,
    dropRetarget: true
  });
  const { selected, legal, drag, handlers } = interaction;
  const targets = new Map(legal.map((m) => [m.to, !!m.capture]));
  const hintIdx = hintSquare ? sqIdx(hintSquare) : -1;

  const cells = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const aRow = flipped ? 7 - row : row;
      const aCol = flipped ? 7 - col : col;
      const idx = aRow * 8 + aCol;
      const sq = squareName(idx);
      const piece = board[idx];
      const cls = ["square", (aRow + aCol) % 2 === 0 ? "light" : "dark"];
      if (lastMove && (sq === lastMove.from || sq === lastMove.to)) cls.push("last-move");
      if (selected === idx) cls.push("selected");
      if (targets.has(idx)) cls.push(targets.get(idx) ? "valid-capture" : "valid-move");
      if (hintIdx === idx) cls.push("hint-square");
      const own = !!movableColor && !!piece && piece.color === movableColor;
      const hidden = anim && anim.from === sq;
      cells.push(
        <div key={idx} className={cls.join(" ")} data-square={sq} data-idx={idx} style={own ? { cursor: "grab" } : undefined}>
          {piece && !hidden && <PieceHtml html={pieces[pieceKey(piece)] || ""} />}
          {col === 7 && <span className="coord-rank">{8 - aRow}</span>}
          {row === 7 && <span className="coord-file">{FILES[aCol]}</span>}
        </div>
      );
    }
  }
  return (
    <>
      <div
        id={id}
        className={className}
        ref={(el) => {
          interaction.boardRef.current = el;
          elRef.current = el;
        }}
        {...handlers}
      >
        {cells}
      </div>
      {anim && elRef.current && <AnimatedPiece key={anim.id} anim={anim} board={elRef.current} flipped={flipped} />}
      {drag &&
        createPortal(
          <div
            style={{
              position: "fixed", pointerEvents: "none", zIndex: 1000, opacity: 0.9,
              transform: drag.pointerType === "mouse" ? "translate(-50%,-50%)" : "translate(-50%,-80%)",
              width: Math.round(drag.size * DRAG_SCALE), height: Math.round(drag.size * DRAG_SCALE), left: drag.x, top: drag.y
            }}
            dangerouslySetInnerHTML={{ __html: drag.pieceHtml ? ghostPieces[(board[drag.idx] ? pieceKey(board[drag.idx]!) : "")] || drag.pieceHtml : "" }}
          />,
          document.body
        )}
    </>
  );
}

/** <img> dari HTML bidak langsung sebagai anak kotak (tanpa pembungkus tambahan). */
function PieceHtml({ html }: { html: string }) {
  const m = html.match(/src="([^"]*)"/);
  if (!m) return null;
  return <img className="piece-img piece" src={m[1]} alt="" draggable={false} decoding="async" />;
}
