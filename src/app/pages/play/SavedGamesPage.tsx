import { isReplayable, resultLabel, formatEloChange } from "../../lib/play/saved-games";
import type { SavedGame } from "../../lib/play/saved-games";

interface SavedGamesPageProps {
  active: boolean;
  games: SavedGame[];
  formatDate: (ms: number) => string;
  onBack: () => void;
  onOpen: (g: SavedGame) => void;
}

export function SavedGamesPage({ active, games, formatDate, onBack, onOpen }: SavedGamesPageProps) {
  return (
    <div id="saved-games-page" className={"page" + (active ? " active" : "")}>
      <div className="topbar">
        <button className="btn-icon" id="saved-games-back-btn" title="Kembali" onClick={onBack}>←</button>
        <div className="brand-row">
          <span className="brand-text">Riwayat Permainan</span>
        </div>
        <span style={{ width: "32px" }} />
      </div>
      <div className="dashboard-content">
        <ul id="saved-games-list" className="saved-games-list">
          {games.map((g) => {
            const change = formatEloChange(g.eloChange);
            const cls = g.result === "win" ? "positive" : g.result === "loss" ? "negative" : "neutral";
            return (
              <li
                key={g.id}
                className={"saved-game-item" + (isReplayable(g) ? "" : " is-incomplete")}
                tabIndex={0}
                role="button"
                onClick={() => onOpen(g)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpen(g);
                  }
                }}
              >
                <div className="saved-game-main">
                  <span className={"saved-game-result " + cls}>{resultLabel(g.result)}</span>
                  <span className="saved-game-opponent">vs {g.opponentName || "Bot"}{g.opponentElo == null ? "" : " (" + g.opponentElo + ")"}</span>
                </div>
                <div className="saved-game-meta">
                  <span>{g.timeControlCategory || ""}</span>
                  {change && <span>Elo {change}</span>}
                  <span>{formatDate(g.endedAt)}</span>
                </div>
              </li>
            );
          })}
        </ul>
        <p id="saved-games-empty" className={"saved-games-empty" + (games.length ? " hidden" : "")}>Belum ada permainan yang tersimpan.</p>
      </div>
    </div>
  );
}
