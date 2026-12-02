import { useState } from "react";
import { SettingsIcon } from "../../components/ActionIcons";
import { NavIcon } from "../../components/NavIcons";
import { DefaultAvatar } from "../profile/ProfileAvatar";
import type { BotGameController, BotGameState } from "../../lib/bot/bot-game";
import { BotBoard } from "./BotBoard";
import { BotControlsPanel } from "./BotControlsPanel";
import { DEFAULT_OPPONENT_AVATAR, OPPONENT_FLAG, opponentInfo } from "./bot-data";
import { useCellSize } from "./useCellSize";

interface BotGameAreaProps {
  hidden: boolean;
  state: BotGameState;
  controller: BotGameController;
  tools: boolean;
  playerPhoto?: string | null;
  /** nama pemain (username) atau "Anda" bila belum masuk */
  playerName: string;
  /** emoji bendera negara pemain ("" bila tidak ada) */
  playerFlag: string;
  /** Elo Rapid pemain; null untuk tamu / belum ada */
  playerElo: number | null;
  showReview: boolean;
  onOpenSettings: () => void;
  onReview: () => void;
  onResign: () => void;
  onUndo: () => void;
}

export function BotGameArea({ hidden, state, controller, tools, playerPhoto, playerName, playerFlag, playerElo, showReview, onOpenSettings, onReview, onResign, onUndo }: BotGameAreaProps) {
  const info = opponentInfo(state.character);
  // Gambar bot hilang/gagal dimuat -> siluet netral, bukan foto bot lain.
  const [failedAvatar, setFailedAvatar] = useState<string | null>(null);
  const avatarSrc = failedAvatar === info.avatar ? DEFAULT_OPPONENT_AVATAR : info.avatar;
  // ukur ulang saat tampilan berganti, lawan/warna berganti, atau tombol kontrol muncul/hilang
  const cellSize = useCellSize(!hidden, [state.character, state.playerColor, tools, showReview, state.status === "over"].join("|"));
  const atStart = state.viewIndex <= 0;
  const atLive = state.viewIndex >= state.positions.length - 1;
  return (
    <div className={"main-content" + (hidden ? " hidden" : "")} id="mainContent">
      <div className="app-header">
        <div className="app-header-row" />
      </div>
      <div className="game-area">
        <div className="opponent-row">
          <div className="player-avatar" id="botOpponentAvatarWrap">
            <img id="opponentAvatar" className="opponent-avatar-img" src={avatarSrc} alt={info.name} onError={() => setFailedAvatar(info.avatar)} />
          </div>
          <div className="player-info">
            <div className="player-name">
              <span id="botOpponentTitle" className={"opponent-title" + (info.title ? "" : " hidden")} data-title={info.title ? info.title.toUpperCase() : undefined}>{info.title}</span>
              <span id="engineName">{info.name}</span>{" "}
              {info.elo !== null ? (
                <span className="elo-muted">
                  (<span id="botOpponentElo">{info.elo}</span>)
                </span>
              ) : null}{" "}
              <span id="botOpponentFlag">{OPPONENT_FLAG}</span>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onOpenSettings} title="Pengaturan">
            <SettingsIcon />
          </button>
        </div>
        <div className="board-wrapper">
          <BotBoard state={state} controller={controller} cellSize={cellSize} />
        </div>
        <div className="player-panel">
          <div className="player-avatar" id="botPlayerAvatar" aria-hidden="true">
            {playerPhoto ? <img src={playerPhoto} alt="" className="profile-avatar-img" /> : <DefaultAvatar />}
          </div>
          <div className="player-info">
            <div className="player-name">
              <span id="botPlayerFlag" className="player-flag">{playerFlag ? playerFlag + " " : ""}</span>
              <span id="botPlayerName">{playerName}</span>{" "}
              {playerElo !== null ? (
                <span className="elo-muted" id="botPlayerEloWrap">
                  (<span id="botPlayerElo">{playerElo}</span>)
                </span>
              ) : null}
            </div>
          </div>
        </div>
        <div className="history-nav-row">
          <button type="button" className="nav-btn" id="navPrev" onClick={() => controller.view(state.viewIndex - 1)} disabled={atStart} title="Mundur" aria-label="Mundur">
            <NavIcon name="prev" />
          </button>
          <button type="button" className="nav-btn" id="navNext" onClick={() => controller.view(state.viewIndex + 1)} disabled={atLive} title="Maju" aria-label="Maju">
            <NavIcon name="next" />
          </button>
        </div>
        <BotControlsPanel
          showReview={showReview}
          over={state.status === "over"}
          tools={tools}
          undoDisabled={state.moves.length === 0 || state.serverBusy}
          onReview={onReview}
          onResign={onResign}
          onUndo={onUndo}
        />
      </div>
    </div>
  );
}
