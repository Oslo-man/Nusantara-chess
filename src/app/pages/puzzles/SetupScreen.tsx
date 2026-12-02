import { useEffect, useState } from "react";
import { ExtendedSettings } from "./ExtendedSettings";
import { usePuzzlesCtx } from "./PuzzlesContext";
import { SettingsGrid } from "./SettingsGrid";

const LOCALES: Record<string, string> = { de: "de-DE", id: "id-ID", hi: "hi-IN", fil: "fil-PH" };

export function SetupScreen() {
  const { t, lang, g, startGame, startDaily, resetForm } = usePuzzlesCtx();
  const [extOpen, setExtOpen] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  useEffect(() => {
    if (!resetDone) return;
    const id = setTimeout(() => setResetDone(false), 1200);
    return () => clearTimeout(id);
  }, [resetDone]);
  let dateStr = "";
  try {
    dateStr = new Date().toLocaleDateString(LOCALES[lang] || "en-US", { day: "numeric", month: "short" });
  } catch {
    /* lokal tak dikenal */
  }
  return (
    <div id="setup-screen" className={"screen" + (g.screen === "setup" ? " active" : "")}>
      <div className="settings-panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={{ margin: "0" }}>{t("settings")}</h2>
          <div style={{ display: "flex", gap: "12px", alignItems: "baseline" }}>
            <a
              href="#"
              id="daily-link"
              className="daily-link"
              onClick={(e) => {
                e.preventDefault();
                startDaily();
              }}
            >
              <span>{t("dailyPuzzle")}</span>
              <span id="daily-link-text">{" \u00b7 " + dateStr}</span> →
            </a>
            <span className="lang-toggle" id="lang-toggle">‎</span>
          </div>
        </div>
        <SettingsGrid />
        <ExtendedSettings open={extOpen} onToggle={() => setExtOpen((v) => !v)} />
        <div className="settings-actions">
          <button className="btn btn-primary" onClick={startGame}>{t("startGame")}</button>
          <button
            className="btn btn-secondary"
            onClick={() => {
              resetForm();
              setExtOpen(false);
              setResetDone(true);
            }}
          >
            {resetDone ? t("done") : t("reset")}
          </button>
        </div>
      </div>
    </div>
  );
}
