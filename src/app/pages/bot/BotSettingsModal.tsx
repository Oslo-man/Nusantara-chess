import { useState } from "react";
import { SettingsIcon } from "../../components/ActionIcons";

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

interface BotSettingsModalProps {
  open: boolean;
  onClose: () => void;
  playerColor: "w" | "b";
  onColorChange: (color: "w" | "b") => void;
  /** "friendly" = dengan alat */
  mode: string;
  onModeChange: (mode: "friendly" | "challenge") => void;
  /** kembali ke layar Pilih Lawan (sesi yang sudah punya langkah bisa dilanjutkan dari sana) */
  onExit: () => void;
  timeMs: number;
  onTimeChange: (ms: number) => void;
  /** baris waktu per gerakan hanya untuk Fahri di mode dengan alat */
  showTime: boolean;
  /** FEN posisi live */
  fen: string;
  /** terapkan FEN; mengembalikan pesan galat atau null */
  onFenApply: (fen: string) => string | null;
  /** info mesin terakhir */
  engineInfo: string;
  pgn: string;
}

export function BotSettingsModal(p: BotSettingsModalProps) {
  const friendly = p.mode === "friendly";
  const [fenDraft, setFenDraft] = useState<string | null>(null);
  const [fenError, setFenError] = useState("");
  const [timeText, setTimeText] = useState<string | null>(null);

  function applyFen() {
    if (fenDraft === null) return;
    const err = p.onFenApply(fenDraft);
    setFenError(err || "");
    setFenDraft(null);
  }

  return (
    <div className="modal-overlay" id="settingsModal" style={{ display: p.open ? "flex" : "none" }} onClick={(e) => { if (e.target === e.currentTarget) p.onClose(); }}>
      <div className="modal-panel bs-modal" role="dialog" aria-modal="true" aria-labelledby="botSettingsTitle">
        <div className="modal-header bs-header">
          <span className="modal-title bs-title" id="botSettingsTitle">
            <SettingsIcon />
            <span>Pengaturan</span>
          </span>
          <button type="button" className="modal-close" onClick={p.onClose} aria-label="Tutup">
            <CloseIcon />
          </button>
        </div>

        <section className="bs-group">
          <h1 className="bs-sec-title">Permainan</h1>
          <div className="bs-field">
            <label className="bs-label" htmlFor="StartPlayerSelect">Warna Bermain</label>
            <select id="StartPlayerSelect" className="level-select bs-select" value={p.playerColor === "w" ? "white" : "black"} onChange={(e) => p.onColorChange(e.target.value === "white" ? "w" : "b")}>
              <option value="white">Main Putih</option>
              <option value="black">Main Hitam</option>
            </select>
          </div>
          <div className="bs-field">
            <label className="bs-label" htmlFor="ModeSelect">Mode Permainan</label>
            <select id="ModeSelect" className="level-select bs-select" value={p.mode} onChange={(e) => p.onModeChange(e.target.value === "friendly" ? "friendly" : "challenge")}>
              <option value="friendly">Dengan alat</option>
              <option value="challenge">Tanpa alat</option>
            </select>
          </div>
        </section>

        <section className="bs-group">
          <div className="bs-field">
            <button type="button" className="bs-exit-btn" id="btnExitBot" onClick={p.onExit}>Keluar</button>
          </div>
          <div className="bs-field bs-time-row input-row" id="timeRow" style={{ display: p.showTime ? "flex" : "none" }}>
            <label className="bs-label input-label" htmlFor="TimePerMove">Waktu per gerakan</label>
            <div className="bs-time-input">
              <input
                id="TimePerMove"
                type="number"
                value={timeText === null ? String(p.timeMs) : timeText}
                onChange={(e) => {
                  setTimeText(e.target.value);
                  const ms = parseInt(e.target.value, 10);
                  if (!isNaN(ms) && ms > 0) p.onTimeChange(ms);
                }}
                onBlur={() => setTimeText(null)}
              />
              <span className="bs-unit">milidetik</span>
            </div>
          </div>
        </section>

        <div className="bs-group bs-field" id="fenSection" style={{ display: friendly ? "block" : "none" }}>
          <h1 className="bs-sec-title">Lanjutan</h1>
          <label className="bs-label bs-sr" htmlFor="FenTextBox">Posisi Papan (FEN)</label>
          <input
            id="FenTextBox"
            type="text"
            value={fenDraft === null ? p.fen : fenDraft}
            onChange={(e) => setFenDraft(e.target.value)}
            onBlur={applyFen}
            onKeyDown={(e) => { if (e.key === "Enter") applyFen(); }}
          />
        </div>
        <div className="bs-group bs-field" id="statusSection" style={{ display: friendly ? "block" : "none" }}>
          <h1 className="bs-sec-title">Status Mesin</h1>
          <div id="output">{fenError || p.engineInfo || "Selamat bermain…"}</div>
        </div>
        <section className="bs-group">
          <h1 className="bs-sec-title">Riwayat Gerakan (PGN)</h1>
          <label className="bs-label bs-sr" htmlFor="PgnTextBox">Riwayat Gerakan (PGN)</label>
          <textarea id="PgnTextBox" readOnly value={p.pgn} />
        </section>
      </div>
    </div>
  );
}
