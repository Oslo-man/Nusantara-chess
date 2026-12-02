import { createPortal } from "react-dom";
import { getPieceSvg } from "../../lib/runtime";
import type { ChessPiece } from "../../lib/runtime";
import type { BoardInteraction } from "../../components/chess/useBoardInteraction";

interface PlayBoardProps {
  id: string;
  /** 64 kotak, indeks 0 = a8 */
  squares: ReadonlyArray<ChessPiece | null>;
  /** sisi yang menghadap bawah */
  orientation: "w" | "b";
  lastMove?: { from: number; to: number } | null;
  /** indeks raja yang sedang skak */
  checkIdx?: number | null;
  /** hanya untuk papan yang bisa dimainkan; tanpa ini papan hanya tampilan */
  interaction?: BoardInteraction;
  premove?: { from: number; to: number | null } | null;
}

/**
 * Papan /play. Markup (`.square.light|dark`, `.piece`, `.last-move`, `.in-check`, `.selected`, `.legal-move`,
 * `.legal-capture`, `.premove-square`) sama dengan versi lama supaya CSS tetap berlaku.
 */
export function PlayBoard({ id, squares, orientation, lastMove, checkIdx, interaction, premove }: PlayBoardProps) {
  const pieces = getPieceSvg();
  const selected = interaction ? interaction.selected : null;
  const legal = interaction ? interaction.legal : [];
  const drag = interaction ? interaction.drag : null;
  const flip = orientation === "b";
  const cells: React.ReactNode[] = [];
  for (let displayRow = 0; displayRow < 8; displayRow++) {
    for (let displayCol = 0; displayCol < 8; displayCol++) {
      const rank = flip ? 7 - displayRow : displayRow;
      const file = flip ? 7 - displayCol : displayCol;
      const idx = rank * 8 + file;
      const piece = squares[idx] || null;
      const cls = ["square", (rank + file) % 2 === 0 ? "light" : "dark"];
      if (lastMove && (idx === lastMove.from || idx === lastMove.to)) cls.push("last-move");
      if (idx === checkIdx) cls.push("in-check");
      if (selected === idx) cls.push("selected");
      const move = legal.find((m) => m.to === idx);
      if (move) cls.push(piece || move.capture || move.enPassant ? "legal-capture" : "legal-move");
      if (premove && (premove.from === idx || premove.to === idx)) cls.push(premove.to === null ? "selected" : "premove-square");
      const dragging = !!drag && drag.idx === idx;
      cells.push(
        <div key={idx} className={cls.join(" ")} data-idx={idx}>
          {piece && (
            <div className="piece" style={dragging ? { opacity: 0.35 } : undefined} dangerouslySetInnerHTML={{ __html: pieces[piece.color + piece.type] || "" }} />
          )}
        </div>
      );
    }
  }
  const handlers = interaction ? interaction.handlers : {};
  return (
    <>
      <div id={id} className="chessboard" ref={interaction ? interaction.boardRef : undefined} style={interaction ? { touchAction: "none" } : undefined} {...handlers}>
        {cells}
      </div>
      {drag &&
        createPortal(
          <div
            style={{
              position: "fixed",
              zIndex: 1000,
              pointerEvents: "none",
              left: drag.x,
              top: drag.y,
              width: Math.round(drag.size * 1.1),
              height: Math.round(drag.size * 1.1),
              transform: drag.pointerType === "touch" || drag.pointerType === "pen" ? "translate(-50%,-135%)" : "translate(-50%,-50%)"
            }}
            dangerouslySetInnerHTML={{ __html: drag.pieceHtml }}
          />,
          document.body
        )}
    </>
  );
}
