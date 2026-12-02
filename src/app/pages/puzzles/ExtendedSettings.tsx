import type { SetupForm } from "../../lib/puzzles/settings-store";
import { Dropdown } from "./Dropdown";
import { usePuzzlesCtx } from "./PuzzlesContext";
import { SelectWithCustom } from "./SettingsGrid";

interface Props {
  open: boolean;
  onToggle: () => void;
}

export function ExtendedSettings({ open, onToggle }: Props) {
  const { t, form, patchForm } = usePuzzlesCtx();
  const tipsLabel = form.tipstemas && form.tipsPiece ? t("hintsAll") : form.tipstemas ? t("hintsThemes") : form.tipsPiece ? t("hintsPiece") : t("hintsNone");
  const min = form.pieceCountMin;
  const max = form.pieceCountMax;
  const pct = (n: number) => ((n - 3) / (32 - 3)) * 100;
  return (
    <div className="extended-settings">
      <button type="button" className={"extended-toggle" + (open ? " open" : "")} onClick={onToggle}>
        <span className="arrow">▶</span>
        <span>{t("advancedSettings")}</span>
      </button>
      <div className={"extended-content" + (open ? " open" : "")} id="extended-content">
        <div className="extended-grid">
          <SelectWithCustom
            field="bonusTime" custom="bonusTimeCustom" customId="bonus-custom" inputId="bonus-custom-value" selectId="bonus-time"
            label={t("bonusTimePerMove")} min={0} max={60} unit={t("secondsUnit")}
            options={[["0", t("none")], ["1", t("second1")], ["2", t("seconds2")], ["3", t("seconds3")], ["5", t("seconds5")]]}
          />
          <div className="setting-group">
            <label htmlFor="error-behavior">{t("onMistake")}</label>
            <select id="error-behavior" value={form.errorBehavior} onChange={(e) => patchForm({ errorBehavior: e.target.value as SetupForm["errorBehavior"] })}>
              <option value="retry">{t("tryAgain")}</option>
              <option value="next">{t("nextPuzzle")}</option>
            </select>
          </div>
          <div className="setting-group">
            <label>{t("showHints")}</label>
            <Dropdown kind="toggle" toggleId="tips-toggle" panelId="tips-panel" display={<span id="tips-display">{tipsLabel}</span>}>
              <label>
                <input type="checkbox" id="tips-temas-cb" checked={form.tipstemas} onChange={(e) => patchForm({ tipstemas: e.target.checked })} />
                <span>{t("hintsThemes")}</span>
              </label>
              <label>
                <input type="checkbox" id="tips-piece-cb" checked={form.tipsPiece} onChange={(e) => patchForm({ tipsPiece: e.target.checked })} />
                <span>{t("hintsPiece")}</span>
              </label>
            </Dropdown>
          </div>
          <div className="setting-group">
            <label htmlFor="color-choice">{t("colorChoice")}</label>
            <select id="color-choice" value={form.colorChoice} onChange={(e) => patchForm({ colorChoice: e.target.value as SetupForm["colorChoice"] })}>
              <option value="mixed">{t("colorMixed")}</option>
              <option value="white">{t("colorWhite")}</option>
              <option value="black">{t("colorBlack")}</option>
              <option value="random">{t("colorRandom")}</option>
            </select>
          </div>
          <div className="setting-group">
            <label htmlFor="show-rating">{t("showRating")}</label>
            <select id="show-rating" value={form.showRating} onChange={(e) => patchForm({ showRating: e.target.value as SetupForm["showRating"] })}>
              <option value="1">{t("on")}</option>
              <option value="0">{t("off")}</option>
            </select>
          </div>
          <div className="setting-group">
            <label>{t("pieceCount")}</label>
            <div className="range-slider-container">
              <span className="range-value" id="piece-count-display">{min === 3 && max === 32 ? t("hintsAll") : min + " \u2013 " + max}</span>
              <div className="range-inputs">
                <div className="range-track" />
                <div className="range-track-active" id="piece-count-track" style={{ left: pct(min) + "%", width: pct(max) - pct(min) + "%" }} />
                <input
                  type="range" id="piece-count-min" min={3} max={32} value={min}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    patchForm({ pieceCountMin: Math.min(v, max) });
                  }}
                />
                <input type="range" id="piece-count-max" min={3} max={32} value={max} onChange={(e) => patchForm({ pieceCountMax: parseInt(e.target.value, 10) })} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
