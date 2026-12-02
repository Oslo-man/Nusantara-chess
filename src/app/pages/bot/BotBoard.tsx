import { createPortal } from "react-dom";
import { useBoardInteraction } from "../../components/chess/useBoardInteraction";
import { getPieceSvg } from "../../lib/runtime";
import type { ChessMove } from "../../lib/runtime";
import { premoveTargets } from "../../lib/bot/premove";
import type { BotGameController, BotGameState } from "../../lib/bot/bot-game";

interface BotBoardProps {
  state: BotGameState;
  controller: BotGameController;
  cellSize: number;
}

/**
 * Papan permainan bot. Markup (tabel `td.board-td`, `.chess-piece`, `.move-hint`, `.piece-ghost`) sama dengan
 * versi lama supaya CSS tetap berlaku. Giliran pemain: langkah biasa; giliran lawan: premove.
 */
export function BotBoard({ state, controller, cellSize }: BotBoardProps) {
  const pieces = getPieceSvg();
  const liveIdx = state.positions.length - 1;
  const atLive = state.viewIndex === liveIdx;
  const shown = state.positions[state.viewIndex];
  const live = state.positions[liveIdx];
  const playersTurn = controller.canMove;
  const active = (state.status === "playing" || state.status === "starting") && atLive;
  const own = (idx: number) => {
    const p = live ? live.board[idx] : null;
    return !!p && p.color === state.playerColor;
  };

  const interaction = useBoardInteraction({
    enabled: active,
    pieceAt: (idx) => (live ? live.board[idx] : null),
    canPick: (idx) => (playersTurn ? controller.canPick(idx) : own(idx)),
    legalMovesFrom: (idx): ChessMove[] =>
      playersTurn ? controller.legalMovesFrom(idx) : live ? premoveTargets(live.board, idx).map((to) => ({ from: idx, to })) : [],
    onMove: (move) => {
      if (playersTurn) controller.playerMove(move);
      else controller.setPremove({ from: move.from, to: move.to });
    },
    onSelectionChange: (idx) => {
      // memilih bidak baru saat giliran lawan menggantikan premove yang lama
      if (idx !== null && !controller.canMove && controller.getState().premove) controller.setPremove(null);
    },
    squareSelector: ".board-td",
    toggleOnReselect: true,
    dropRetarget: true,
    dragThreshold: 3
  });
  const { selected, legal, drag, handlers } = interaction;

  // Premove yang sudah lengkap: klik asalnya membatalkan; klik kotak lain yang bukan bidak sendiri juga membatalkan.
  function onPointerDownCapture(e: React.PointerEvent<HTMLDivElement>) {
    const pm = state.premove;
    if (!pm || playersTurn || !active) return;
    const td = (e.target as HTMLElement).closest(".board-td") as HTMLElement | null;
    if (!td || td.dataset.idx == null) return;
    const idx = parseInt(td.dataset.idx, 10);
    if (idx === pm.from) {
      controller.setPremove(null);
      e.stopPropagation();
    } else if (!own(idx)) {
      controller.setPremove(null);
    }
  }

  const hintTargets = new Set(playersTurn && atLive ? legal.map((m) => m.to) : []);
  const premove = atLive ? state.premove : null;
  const rows = [];
  if (shown) {
    for (let y = 0; y < 8; y++) {
      const cells = [];
      for (let x = 0; x < 8; x++) {
        const idx = state.playerColor === "w" ? y * 8 + x : 63 - (y * 8 + x);
        const piece = shown.board[idx];
        const dark = ((y ^ x) & 1) === 1;
        const cls = ["board-td", dark ? "board-dark" : "board-light"];
        if (selected === idx || (premove && !premove.to && premove.from === idx)) cls.push("selected");
        if (state.lastMove && (idx === state.lastMove.from || idx === state.lastMove.to)) cls.push("last-move");
        if (premove && (idx === premove.from || idx === premove.to)) cls.push("premove-square");
        const isDragSource = !!drag && drag.idx === idx;
        cells.push(
          <td
            key={idx}
            className={cls.join(" ")}
            data-idx={idx}
            data-ui-x={x}
            data-ui-y={y}
            style={{ width: cellSize + "px", height: cellSize + "px", backgroundColor: dark ? "var(--board-dark)" : "var(--board-light)" }}
          >
            {piece && <div className={"chess-piece" + (isDragSource ? " is-dragging-source" : "")} dangerouslySetInnerHTML={{ __html: pieces[piece.color + piece.type] || "" }} />}
            {hintTargets.has(idx) && <div className={piece ? "move-hint move-hint-capture" : "move-hint"} />}
          </td>
        );
      }
      rows.push(<tr key={y}>{cells}</tr>);
    }
  }

  return (
    <>
      <div id="board" {...handlers} onPointerDownCapture={onPointerDownCapture}>
        <table className="no-highlight" cellPadding={0} cellSpacing={0}>
          <tbody>{rows}</tbody>
        </table>
      </div>
      {drag &&
        createPortal(
          <div
            className="piece-ghost"
            style={{
              width: Math.round(cellSize * 1.18) + "px",
              height: Math.round(cellSize * 1.18) + "px",
              left: drag.x + "px",
              top: drag.y + "px",
              transform: drag.pointerType === "touch" || drag.pointerType === "pen" ? "translate(-50%,-135%)" : undefined
            }}
            dangerouslySetInnerHTML={{ __html: drag.pieceHtml }}
          />,
          document.body
        )}
    </>
  );
}
