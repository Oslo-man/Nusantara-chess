import { useEffect, useState } from "react";
import Arrow from "./svg/arrow";
import type { ImportKind } from "../../lib/review/review-controller";
import { copyFen } from "./browser-io";
import { useReviewCtx } from "./ReviewContext";

export const FORMATS: Array<[string, string, string, string]> = [
  ["chesscom", "Chess.com", "/images/bc-chesscom.svg", "platform"],
  ["lichess", "Lichess.org", "/images/bc-lichess.svg", "platform"],
  ["pgn", "PGN", "/images/bc-pgn.svg", "format"],
  ["fen", "FEN", "/images/bc-json.svg", "format"],
];
export const TYPES: Array<[string, string, string]> = [
  ["Cepat", "/images/bc-quick.svg", "14"],
  ["Dasar", "/images/bc-standard.svg", "16"],
  ["Kustom", "/images/bc-deep.svg", "custom"],
];
const CUSTOM_DEPTHS: Array<[number, string]> = [
  [12, "kilat"], [13, ""], [14, "cepat"], [15, "disarankan"], [16, "seimbang"], [17, ""], [18, "akurat"], [20, "dalam"], [22, "maksimal"],
];

const INFO: Record<ImportKind, { label: string; icon: string; platform: boolean }> = {
  chesscom: { label: "Chess.com", icon: "/images/bc-chesscom.svg", platform: true },
  lichess: { label: "Lichess.org", icon: "/images/bc-lichess.svg", platform: true },
  pgn: { label: "PGN", icon: "/images/bc-pgn.svg", platform: false },
  fen: { label: "FEN", icon: "/images/bc-json.svg", platform: false }
};

export function Form() {
  const { controller, state } = useReviewCtx();
  const kind = state.importKind;
  const info = INFO[kind];
  const [fmtOpen, setFmtOpen] = useState(false);
  const [text, setText] = useState("");
  // Ganti sumber (atau controller siap): isi kolom dengan pengguna terakhir untuk sumber itu.
  useEffect(() => {
    setText(controller ? controller.savedUser(kind) : "");
  }, [controller, kind]);
  const submit = () => controller && controller.submitImport(text);
  const err = state.importError;
  const depthOn = (d: string) => state.depthMode === d;
  const depthValue = state.depthMode === "custom" ? state.customDepth : Number(state.depthMode);
  return (
    <form className="bc-form" id="importForm" autoComplete="off" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="bc-error" id="importError" role="alert" hidden={!err}>
        {err && <><b>{err.title}</b><span>{err.msg}</span></>}
      </div>
      <label className="sr-only" htmlFor="importInput">Isian impor</label>
      <textarea
        id="importInput"
        rows={1}
        spellCheck={false}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
        placeholder={info.platform ? "Masukkan pengguna " + info.label + " di sini" : "Tempel kode " + info.label + " di sini"}
      />
      <div className="fmt-select" id="importChoices">
        <button type="button" className={"fmt-current" + (fmtOpen ? " open" : "")} id="fmtToggle" aria-expanded={fmtOpen} aria-controls="fmtOptions" onClick={() => setFmtOpen((o) => !o)}>
          <img id="fmtIcon" src={info.icon} alt="" width={28} height={28} draggable={false} />
          <span id="fmtLabel">{info.label}</span>
          <span className="bc-chevron" aria-hidden="true"><Arrow class="bc-arrow-fill" /></span>
        </button>
        <div className="fmt-options" id="fmtOptions" hidden={!fmtOpen}>
          <h6 className="fmt-head">
            <img src="/images/bc-formats.svg" alt="" width={18} height={18} draggable={false} />
            Format Game
          </h6>
          <ul className="fmt-grid">
            {FORMATS.map(([key, label, icon]) => (
              <li key={key}>
                <button type="button" className="import-choice fmt-opt" data-import={key} data-label={label} onClick={() => { if (controller) controller.setImportKind(key as ImportKind); setFmtOpen(false); }}>
                  <img src={icon} alt="" draggable={false} />
                  {label}
                </button>
              </li>
            ))}
          </ul>
          <h6 className="fmt-head">
            <img src="/images/bc-type.svg" alt="" width={20} height={20} draggable={false} />
            Tipe Analisis
          </h6>
          <ul className="depth-grid" id="depthOptions">
            {TYPES.map(([label, icon, d]) => (
              <li key={d}>
                <button type="button" className={"depth-opt" + (depthOn(d) ? " on" : "")} data-depth={String(d)} title={d === "custom" ? "Pilih kedalaman sendiri" : `Kedalaman: ${d}`} aria-pressed={depthOn(d)} onClick={() => controller && controller.setDepthMode(d as "14" | "16" | "custom")}>
                  <img src={icon} alt="" draggable={false} />
                  {label}
                </button>
              </li>
            ))}
          </ul>
          <div className="bc-custom-depth" id="customDepthBox" hidden={state.depthMode !== "custom"}>
            <h6 className="fmt-head">Kedalaman (Depth)</h6>
            <ul className="depth-grid" id="customDepthOptions">
              {CUSTOM_DEPTHS.map(([d, note]) => (
                <li key={d}>
                  <button type="button" className={"depth-opt depth-num" + (state.customDepth === d ? " on" : "")} data-cdepth={String(d)} aria-pressed={state.customDepth === d} title={`Kedalaman ${d}`} onClick={() => controller && controller.setCustomDepth(d)}>
                    <b>{d}</b>{note ? <small>{note}</small> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <select id="reviewDepth" value={String(depthValue)} onChange={() => undefined} hidden aria-hidden="true" tabIndex={-1}>
            {[12, 13, 14, 15, 16, 17, 18, 20, 22].map(d => <option key={d} value={String(d)}>{d}</option>)}
          </select>
        </div>
      </div>
      <button type="submit" className="bc-primary" id="importSubmit">{info.platform ? "Daftar permainan" : "Analisis"}</button>
      <div className="bc-fen-extra" id="fenExtra" hidden={kind !== "fen"}>
        <button type="button" className="bc-secondary" id="copyFen" onClick={() => controller && copyFen(controller)}>Salin FEN saat ini</button>
        <div className="bc-small" id="fenOut" style={{ wordBreak: "break-all" }}>{state.fen}</div>
      </div>
    </form>
  );
}
