import { useEffect } from "react";
import { NavIcon } from "../../components/NavIcons";
import { ResignIcon, OptionsIcon } from "../../components/ActionIcons";
import { useBoardInteraction } from "../../components/chess/useBoardInteraction";
import type { ChessMove, NcUser } from "../../lib/runtime";
import { flagEmoji } from "../../lib/runtime";
import { formatMs } from "../../lib/play/play-game";
import type { Outcome, PlayGameController, PlayState } from "../../lib/play/play-game";
import { MoveHistory } from "./MoveHistory";
import { PlayAvatar } from "./PlayAvatar";
import { PlayBoard } from "./PlayBoard";

const LOW_TIME_MS = 20000;

const formatChange = (v: number | undefined) => (v === undefined ? "" : v > 0 ? " +" + v : v < 0 ? " " + v : " ±0");
const changeClass = (v: number | undefined) => (v === undefined ? "" : v > 0 ? "positive" : v < 0 ? "negative" : "neutral");

interface GamePageProps {
  active: boolean;
  state: PlayState;
  controller: PlayGameController;
  user: NcUser | null;
  /** Elo pemain untuk kategori permainan ini (sebelum hasil) */
  playerElo: number | undefined;
  /** hasil dari server; Elo baru + perubahan tampil di samping nama */
  outcome: Outcome | null;
  onResign: () => void;
  onOpenOptions: () => void;
  children?: React.ReactNode;
}

function Clock({ id, ms, running }: { id: string; ms: number; running: boolean }) {
  return (
    <div className={"player-clock" + (ms <= LOW_TIME_MS ? " low-time" : "") + (running ? " is-running" : "")} id={id}>
      {formatMs(ms)}
    </div>
  );
}

export function GamePage({ active, state, controller, user, playerElo, outcome, onResign, onOpenOptions, children }: GamePageProps) {
  const liveIdx = state.positions.length - 1;
  const atLive = state.viewIndex === liveIdx;
  const shown = state.positions[state.viewIndex];
  const live = state.positions[liveIdx];
  const playing = state.status === "playing";
  const boardActive = playing && atLive;
  const canMove = controller.canMove;

  const interaction = useBoardInteraction({
    enabled: boardActive,
    pieceAt: (idx) => (live ? live.board[idx] : null),
    canPick: (idx) => controller.canPick(idx),
    legalMovesFrom: (idx): ChessMove[] => (canMove ? controller.legalMovesFrom(idx) : controller.premoveTargets(idx).map((to) => ({ from: idx, to }))),
    onMove: (move) => {
      if (controller.canMove) controller.playerMove(move);
      else {
        const p = live ? live.pieceAt(move.from) : null;
        controller.setPremove({ from: move.from, to: move.to, piece: p ? p.type : "" });
      }
    },
    onSelectionChange: (idx) => {
      const pm = controller.getState().premove;
      if (idx !== null && live) {
        if (controller.canMove) {
          if (pm) controller.setPremove(null);
        } else {
          const p = live.pieceAt(idx);
          controller.setPremove({ from: idx, to: null, piece: p ? p.type : "" });
        }
      } else if (pm && pm.to === null) {
        controller.setPremove(null);
      }
    },
    squareSelector: ".square",
    toggleOnReselect: !canMove
  });

  // Papan terkunci (lihat riwayat / permainan selesai): buang pilihan yang tersisa.
  const clearSelection = interaction.clear;
  useEffect(() => {
    if (!boardActive) clearSelection();
  }, [boardActive, clearSelection]);

  // Premove lengkap: klik apa pun membatalkannya (bidak sendiri lalu memulai premove baru).
  function onPointerDownCapture() {
    const pm = state.premove;
    if (pm && pm.to !== null && boardActive && !canMove) controller.setPremove(null);
  }

  let checkIdx: number | null = null;
  if (shown) {
    for (let i = 0; i < 64; i++) {
      const p = shown.board[i];
      if (p && p.type === "k" && p.color === shown.turn && shown.inCheck(p.color)) checkIdx = i;
    }
  }
  const lastMove = state.viewIndex >= 1 ? state.lastMoves[state.viewIndex - 1] || null : null;
  const bot = state.bot;
  const isGuest = !!(user && user.isGuest);
  const running = playing && !!live;
  const playersTurn = running && live.turn === state.playerColor;
  const showChange = !!outcome && !(outcome.guest || (outcome.user && outcome.user.isGuest));
  const playerElo2 = showChange && outcome ? outcome.eloAfter : playerElo;
  const flag = user ? flagEmoji(user.country as string | null | undefined) : "";
  const maxView = liveIdx;

  return (
    <div id="game-page" className={"page" + (active ? " active" : "")}>
      <div className="main-content">
        <div className="app-header">
          <div className="app-header-row" />
        </div>
        <div className="game-area">
          <div className="opponent-row">
            <div className="player-avatar" id="game-opponent-avatar">
              <PlayAvatar photo={bot ? bot.avatarImage : null} className="opponent-avatar-img" />
            </div>
            <div className="player-info">
              <div className="player-name">
                <span id="game-opponent-title" className={"opponent-title" + (bot && bot.title ? "" : " hidden")} data-title={bot && bot.title ? String(bot.title).toUpperCase() : undefined}>
                  {bot && bot.title ? bot.title : ""}
                </span>
                <span id="game-opponent-name">{bot ? bot.name : "Bot"}</span>{" "}
                <span className="elo-muted">
                  (<span id="game-opponent-elo">{bot ? bot.elo : 1500}</span>
                  <span id="game-opponent-elo-change" className={"elo-change-inline " + (showChange && outcome ? changeClass(outcome.opponentEloChange) : "hidden")}>
                    {showChange && outcome ? formatChange(outcome.opponentEloChange) : ""}
                  </span>
                  )
                </span>{" "}
                <span id="game-opponent-flag">{bot && bot.flag ? bot.flag : "🏳️"}</span>
              </div>
            </div>
            <Clock id="opponent-clock" ms={state.botMs} running={running && !playersTurn} />
          </div>
          <div className="board-wrapper" onPointerDownCapture={onPointerDownCapture}>
            {shown && (
              <PlayBoard
                id="chessboard"
                squares={shown.board}
                orientation={state.playerColor}
                lastMove={lastMove}
                checkIdx={checkIdx}
                interaction={boardActive ? interaction : undefined}
                premove={boardActive ? state.premove : null}
              />
            )}
          </div>
          <div className="player-panel">
            <div className="player-avatar" id="player-panel-avatar-wrap">
              <PlayAvatar photo={user ? user.profilePhoto : null} className="profile-avatar-img" />
            </div>
            <div className="player-info">
              <div className="player-name">
                <span id="game-player-flag" className="player-flag">{flag ? flag + " " : ""}</span>
                <span id="game-player-name">{user && user.username ? user.username : "Anda"}</span>{" "}
                <span className={"elo-muted" + (isGuest ? " hidden" : "")}>
                  (<span id="game-player-elo">{isGuest ? "" : playerElo2 === undefined ? 1500 : playerElo2}</span>
                  <span id="game-player-elo-change" className={"elo-change-inline " + (showChange && outcome ? changeClass(outcome.eloChange === null ? undefined : outcome.eloChange) : "hidden")}>
                    {showChange && outcome ? formatChange(outcome.eloChange === null ? undefined : outcome.eloChange) : ""}
                  </span>
                  )
                </span>
              </div>
            </div>
            <Clock id="player-clock" ms={state.playerMs} running={running && playersTurn} />
          </div>
          <div className="move-nav-panel">
            <button type="button" className="nav-btn" id="nav-back-btn" title="Mundur" aria-label="Mundur" disabled={state.viewIndex <= 0} onClick={() => controller.view(state.viewIndex - 1)}>
              <NavIcon name="prev" />
            </button>
            <button type="button" className="nav-btn" id="nav-forward-btn" title="Maju" aria-label="Maju" disabled={state.viewIndex >= maxView} onClick={() => controller.view(state.viewIndex + 1)}>
              <NavIcon name="next" />
            </button>
          </div>
          <div className="controls-panel">
            <button type="button" className="ctrl-btn" id="resign-btn" title="Menyerah" aria-label="Menyerah" onClick={onResign}>
              <ResignIcon />
            </button>
            <button type="button" className="ctrl-btn" id="options-btn" title="Pilihan" aria-label="Pilihan" onClick={onOpenOptions}>
              <OptionsIcon />
            </button>
          </div>
          {children}
          <div className="move-history-wrap">
            <h3>Riwayat Langkah</h3>
            <MoveHistory id="move-history" sans={state.sans} activePly={state.viewIndex === liveIdx ? 0 : state.viewIndex} followEnd={atLive} />
          </div>
        </div>
      </div>
    </div>
  );
}
