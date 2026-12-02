import { createPortal } from "react-dom";
import { getPieceSvg } from "../../lib/runtime";
import type { ChessPiece } from "../../lib/runtime";
import type { BoardInteraction } from "./useBoardInteraction";

const FILES = "abcdefgh";

interface ChessBoardProps {
  id?: string;
  /** awalan class CSS papan: "lesson" -> .lesson-board/.lesson-square (gaya sudah ada) */
  classPrefix: string;
  ariaLabel: string;
  /** 64 kotak, rank 8 lebih dulu (indeks 0 = a8) */
  squares: ReadonlyArray<ChessPiece | null>;
  interaction: BoardInteraction;
  enabled: boolean;
  /** hanya bidak warna ini yang bisa diambil (null = tak ada) */
  movableColor: "w" | "b" | null;
  lastMove: { from: number; to: number } | null;
  /** papan terkunci (class is-locked) */
  locked?: boolean;
  /** kilatan salah (class is-wrong-flash) */
  wrongFlash?: boolean;
  /** hadap papan; "b" memutar 180° */
  orientation?: "w" | "b";
}

/** Papan catur presentasional: tidak tahu aturan, hanya menggambar kotak/bidak/penanda dan meneruskan input. */
export function ChessBoard({ id, classPrefix, ariaLabel, squares, interaction, enabled, movableColor, lastMove, locked, wrongFlash, orientation = "w" }: ChessBoardProps) {
  const { selected, legal, drag, boardRef, handlers } = interaction;
  const pieces = getPieceSvg();
  const targets = new Set(legal.map((m) => m.to));
  const cells = [];
  // Belum ada posisi (mis. saat SSR atau data belum dimuat): papan kosong tanpa kotak.
  for (let n = 0; n < (squares.length === 64 ? 64 : 0); n++) {
    const idx = orientation === "w" ? n : 63 - n;
    const r = Math.floor(idx / 8);
    const f = idx % 8;
    const piece = squares[idx];
    const cls = [classPrefix + "-square", (f + (8 - r)) % 2 === 0 ? "light" : "dark"];
    if (lastMove && (idx === lastMove.from || idx === lastMove.to)) cls.push("is-last-move");
    if (selected === idx) cls.push("is-selected");
    const isTarget = enabled && targets.has(idx);
    if (isTarget) {
      cls.push("is-target");
      if (piece) cls.push("has-piece");
    }
    const movable = enabled && !!piece && piece.color === movableColor;
    if (movable) cls.push("can-move");
    if (drag && drag.idx === idx) cls.push("is-dragging");
    const focusable = movable || isTarget;
    cells.push(
      <div
        key={idx}
        className={cls.join(" ")}
        data-idx={idx}
        tabIndex={focusable ? 0 : undefined}
        role={focusable ? "button" : undefined}
        aria-label={focusable ? FILES[f] + (8 - r) + (piece ? " " + piece.color + piece.type : "") : undefined}
        dangerouslySetInnerHTML={{ __html: piece ? pieces[piece.color + piece.type] || "" : "" }}
      />
    );
  }
  return (
    <>
      <div
        ref={boardRef}
        className={classPrefix + "-board" + (locked ? " is-locked" : "") + (wrongFlash ? " is-wrong-flash" : "")}
        id={id}
        role="group"
        aria-label={ariaLabel}
        {...handlers}
      >
        {cells}
      </div>
      {drag &&
        createPortal(
          <div
            className={classPrefix + "-drag-ghost"}
            style={{ left: drag.x, top: drag.y, width: drag.size * 0.88, height: drag.size * 0.88 }}
            dangerouslySetInnerHTML={{ __html: drag.pieceHtml }}
          />,
          document.body
        )}
    </>
  );
}
