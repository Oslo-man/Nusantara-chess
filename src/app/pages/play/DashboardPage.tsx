import { SettingsIcon } from "../../components/ActionIcons";
import type { ServerMatch, TimeControl } from "../../lib/play/play-game";
import { ResumeBanner } from "./ResumeBanner";
import { TimeControlDropdown } from "./TimeControlDropdown";

interface DashboardPageProps {
  active: boolean;
  timeControl: TimeControl | null;
  onTimeControlChange: (tc: TimeControl) => void;
  resume: ServerMatch | null;
  onResume: () => void;
  onFindMatch: () => void;
  onOpenSettings: () => void;
  onOpenSaved: () => void;
}

export function DashboardPage({ active, timeControl, onTimeControlChange, resume, onResume, onFindMatch, onOpenSettings, onOpenSaved }: DashboardPageProps) {
  return (
    <div id="dashboard-page" className={"page" + (active ? " active" : "")}>
      <div className="topbar">
        <button className="btn-icon" id="dashboard-settings-btn" title="Enter Code" onClick={onOpenSettings}>
          <SettingsIcon />
        </button>
      </div>
      <div className="dashboard-content">
        <ResumeBanner match={resume} onResume={onResume} />
        <h2 className="section-title">Kontrol Waktu</h2>
        <TimeControlDropdown value={timeControl} onChange={onTimeControlChange} />
        <button className="btn-primary btn-find-match" id="find-match-btn" disabled={!timeControl} onClick={onFindMatch}>
          {timeControl ? "Cari Lawan" : "Pilih kontrol waktu dulu"}
        </button>
        <button type="button" className="btn-secondary btn-find-match" id="open-saved-games-btn" onClick={onOpenSaved}>Riwayat Permainan</button>
      </div>
    </div>
  );
}
