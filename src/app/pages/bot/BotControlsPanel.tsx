import { ResignIcon, UndoIcon, ReviewIcon } from "../../components/ActionIcons";

interface BotControlsPanelProps {
  /** tampilkan tombol ulasan (permainan selesai & ada langkah) */
  showReview: boolean;
  /** permainan selesai: tombol menyerah disembunyikan */
  over: boolean;
  /** mode dengan alat: tombol batalkan tampil */
  tools: boolean;
  undoDisabled: boolean;
  onReview: () => void;
  onResign: () => void;
  onUndo: () => void;
}

export function BotControlsPanel({ showReview, over, tools, undoDisabled, onReview, onResign, onUndo }: BotControlsPanelProps) {
  return (
    <div className="controls-panel">
      <button type="button" className="ctrl-btn" id="btnReview" onClick={onReview} title="Ulasan Permainan" aria-label="Ulasan Permainan" style={{ display: showReview ? "flex" : "none" }}>
        <ReviewIcon />
      </button>
      <button type="button" className="ctrl-btn" id="btnResign" onClick={onResign} title="Menyerah" aria-label="Menyerah" style={{ display: over ? "none" : "flex" }}>
        <ResignIcon />
      </button>
      <button type="button" className="ctrl-btn" id="btnUndo" onClick={onUndo} disabled={undoDisabled} title="Batalkan" aria-label="Batalkan" style={{ display: tools ? "flex" : "none" }}>
        <UndoIcon />
      </button>
    </div>
  );
}
