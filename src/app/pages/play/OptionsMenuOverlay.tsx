interface OptionsMenuOverlayProps {
  open: boolean;
  /** permainan masih berjalan */
  gameActive: boolean;
  /** belum ada langkah -> boleh dibatalkan tanpa rating */
  canCancel: boolean;
  onClose: () => void;
  onCancel: () => void;
  onCopyPgn: () => void;
  onSharePgn: () => void;
}

export function OptionsMenuOverlay({ open, gameActive, canCancel, onClose, onCancel, onCopyPgn, onSharePgn }: OptionsMenuOverlayProps) {
  return (
    <div className={"options-menu-overlay" + (open ? "" : " hidden")} id="options-menu-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="options-menu-box">
        <h3>Pilihan</h3>
        <button type="button" className={"option-item" + (gameActive && canCancel ? "" : " hidden")} id="option-cancel-btn" onClick={onCancel}>Batalkan</button>
        <button type="button" className={"option-item" + (gameActive ? " hidden" : "")} id="option-copy-pgn-btn" onClick={onCopyPgn}>Salin PGN</button>
        <button type="button" className={"option-item" + (gameActive ? " hidden" : "")} id="option-share-pgn-btn" onClick={onSharePgn}>Bagikan PGN</button>
        <button type="button" className="option-item option-item-close" id="option-close-btn" onClick={onClose}>Tutup</button>
      </div>
    </div>
  );
}
