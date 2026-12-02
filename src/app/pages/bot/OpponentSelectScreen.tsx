import { useState } from "react";
import { CharacterDashboard } from "./CharacterDashboard";
import { PlaceholderBotRow } from "./PlaceholderBotRow";
import { opponentInfo } from "./bot-data";

export interface PracticeMatchSummary {
  id: number | string;
  character: string;
}

interface OpponentSelectScreenProps {
  hidden: boolean;
  /** karakter terpilih (null = belum memilih) */
  selected: string | null;
  onSelect: (id: string) => void;
  /** "Dengan Alat" = mode friendly */
  tools: boolean;
  onToolsChange: (on: boolean) => void;
  resume: PracticeMatchSummary | null;
  onStart: () => void;
  onResume: () => void;
}

export function OpponentSelectScreen({ hidden, selected, onSelect, tools, onToolsChange, resume, onStart, onResume }: OpponentSelectScreenProps) {
  const [placeholder, setPlaceholder] = useState<string | null>(null);

  function selectBot(id: string) {
    setPlaceholder(null);
    onSelect(id);
  }

  const startDisabled = !selected || !!placeholder;

  return (
    <div id="opponent-select-screen" className={"opponent-select-screen" + (hidden ? " hidden" : "")}>
      <div className="opponent-select-box">
        <h1 className="opponent-select-title">Pilih Lawan</h1>
        <CharacterDashboard selectedId={placeholder ? null : selected} onSelect={selectBot} />
        <PlaceholderBotRow selectedId={placeholder ? null : selected} placeholder={placeholder} onSelect={selectBot} onSelectPlaceholder={setPlaceholder} />
        <label className="mode-toggle" htmlFor="opponent-tools-toggle">
          <span className="mode-toggle-text">
            <span className="mode-toggle-title">Dengan Alat</span>
            <span className="mode-toggle-desc">Batalkan langkah, analisis, dan posisi kustom</span>
          </span>
          <input type="checkbox" id="opponent-tools-toggle" className="mode-toggle-input" role="switch" checked={tools} onChange={(e) => onToolsChange(e.target.checked)} />
          <span className="mode-toggle-switch" aria-hidden="true">
            <span className="mode-toggle-thumb" />
          </span>
        </label>
        <button type="button" className="btn-start-match" id="opponent-select-start-btn" disabled={startDisabled} aria-disabled={startDisabled ? "true" : "false"} onClick={onStart}>
          Mulai Bermain
        </button>
        <button type="button" className={"btn-resume-match" + (resume ? "" : " hidden")} id="opponent-resume-btn" onClick={onResume}>
          <span>Lanjutkan Permainan</span> (<span id="opponent-resume-name">{resume ? opponentInfo(resume.character).name : ""}</span>)
        </button>
      </div>
    </div>
  );
}
