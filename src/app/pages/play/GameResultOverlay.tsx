import type { Outcome } from "../../lib/play/play-game";

const REASONS: Record<string, string> = {
  checkmate: "Skakmat",
  stalemate: "Skak pat",
  "fifty-move": "Aturan 50 langkah",
  "dead-position": "Material tidak cukup",
  resign: "Menyerah",
  timeout: "Waktu habis",
  "draw-agreement": "Kesepakatan remis"
};

interface GameResultOverlayProps {
  /** null = tersembunyi */
  outcome: Outcome | null;
  onAgain: () => void;
  onReview: () => void;
  onClose: () => void;
}

export function GameResultOverlay({ outcome, onAgain, onReview, onClose }: GameResultOverlayProps) {
  const result = outcome ? outcome.result : "draw";
  const title = result === "win" ? "Menang" : result === "loss" ? "Kalah" : "Remis";
  const change = outcome ? outcome.eloChange : null;
  const noElo = !outcome || outcome.guest || change === null || change === undefined;
  const changeStr = change && change > 0 ? "+" + change : change && change < 0 ? String(change) : "±0";
  return (
    <div className={"game-result-overlay" + (outcome ? "" : " hidden")} id="game-result-overlay">
      <div className="game-result-box">
        <div className={"game-result-title is-" + result} id="game-result-title">{title}</div>
        <div className="game-result-subtitle" id="game-result-subtitle">{(outcome && outcome.reason && REASONS[outcome.reason]) || ""}</div>
        <div className="game-result-elo" id="game-result-elo">{noElo ? "" : "Elo " + changeStr + " → " + (outcome as Outcome).eloAfter}</div>
        <button type="button" className="btn-primary game-result-full-btn" id="game-result-again-btn" onClick={onAgain}>Main Lagi</button>
        <button type="button" className="btn-secondary game-result-full-btn" id="game-result-review-btn" onClick={onReview}>Ulasan Permainan</button>
        <button type="button" className="btn-secondary game-result-full-btn" id="game-result-close-btn" onClick={onClose}>Tutup</button>
      </div>
    </div>
  );
}
