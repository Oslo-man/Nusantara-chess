interface BotGameOverModalProps {
  open: boolean;
  result: "win" | "draw" | "loss" | null;
  /** nama lawan tanpa Elo */
  opponent: string;
  onNewGame: () => void;
  onReview: () => void;
  onWait: () => void;
}

export function BotGameOverModal({ open, result, opponent, onNewGame, onReview, onWait }: BotGameOverModalProps) {
  let message = "Permainan selesai";
  if (result === "win") message = "Kamu mengalahkan " + opponent + "!";
  else if (result === "draw") message = "Kamu berhasil bertahan melawan " + opponent + "!";
  else if (result === "loss") message = "haha masih bisa kalah sama " + opponent + "!";
  return (
    <div className="modal-overlay-bottom" id="gameOverModal" style={{ display: open ? "flex" : "none" }}>
      <div className="gameover-panel">
        <div className="gameover-message" id="gameOverMessage">{message}</div>
        <div className="gameover-buttons">
          <button type="button" className="gameover-btn gameover-btn-primary" onClick={onNewGame}>Permainan Baru</button>
          <button type="button" className="gameover-btn gameover-btn-secondary" onClick={onReview}>Ulasan Permainan</button>
          <button type="button" className="gameover-btn gameover-btn-secondary" onClick={onWait}>Tunggu</button>
        </div>
      </div>
    </div>
  );
}
