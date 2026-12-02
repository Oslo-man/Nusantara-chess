import type { SetupForm } from "../../lib/puzzles/settings-store";
import { Dropdown } from "./Dropdown";
import { usePuzzlesCtx } from "./PuzzlesContext";
import { ThemeFilter } from "./ThemeFilter";

type SelectKey = "timeLimit" | "startRating" | "maxErrors" | "ratingIncrease" | "bonusTime";
type CustomKey = "timeLimitCustom" | "startRatingCustom" | "maxErrorsCustom" | "ratingIncreaseCustom" | "bonusTimeCustom";

interface FieldProps {
  field: SelectKey;
  custom: CustomKey;
  customId: string;
  inputId: string;
  selectId: string;
  label: string;
  options: Array<[string, string]>;
  min: number;
  max: number;
  unit: string;
}

/** Select + kolom angka "kustom..." (kolom tampil hanya saat pilihan = kustom). */
export function SelectWithCustom({ field, custom, customId, inputId, selectId, label, options, min, max, unit }: FieldProps) {
  const { t, form, patchForm, formEpoch } = usePuzzlesCtx();
  return (
    <div className="setting-group">
      <label htmlFor={selectId}>{label}</label>
      <select id={selectId} value={form[field]} onChange={(e) => patchForm({ [field]: e.target.value } as Partial<SetupForm>)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>{text}</option>
        ))}
        <option value="custom">kustom...</option>
      </select>
      <div id={customId} className="custom-input" style={{ display: form[field] === "custom" ? "flex" : "none" }}>
        <input
          key={formEpoch}
          type="number"
          id={inputId}
          min={min}
          max={max}
          defaultValue={form[custom]}
          placeholder={min + "-" + max}
          onChange={(e) => {
            const n = parseInt(e.target.value, 10);
            if (Number.isFinite(n)) patchForm({ [custom]: n } as Partial<SetupForm>);
          }}
        />{" "}
        <span className="custom-unit">{unit}</span>
      </div>
    </div>
  );
}

export function SettingsGrid() {
  const { t, form, patchForm } = usePuzzlesCtx();
  const soundLabel = form.soundMoves && form.soundEffects ? t("soundAllOn") : form.soundMoves ? t("soundMoves") : form.soundEffects ? t("soundEffects") : t("soundOff");
  return (
    <div className="settings-grid">
      <SelectWithCustom
        field="timeLimit" custom="timeLimitCustom" customId="time-custom" inputId="time-custom-value" selectId="time-limit"
        label={t("timeLimit")} min={1} max={999} unit={t("minutesUnit")}
        options={[["60", t("minute1")], ["180", t("minutes3")], ["300", t("minutes5")], ["600", t("minutes10")], ["0", t("unlimited")]]}
      />
      <SelectWithCustom
        field="startRating" custom="startRatingCustom" customId="rating-custom" inputId="rating-custom-value" selectId="start-rating"
        label={t("startRating")} min={0} max={3200} unit="Rating"
        options={[["600", t("veryEasy")], ["1000", t("easy")], ["1400", t("medium")], ["1800", t("advanced")], ["2200", t("hard")], ["2600", t("veryHard")], ["3000", t("insane")]]}
      />
      <SelectWithCustom
        field="maxErrors" custom="maxErrorsCustom" customId="errors-custom" inputId="errors-custom-value" selectId="max-errors"
        label={t("mistakes")} min={1} max={99} unit={t("mistakesUnit")}
        options={[["1", t("mistake1")], ["3", t("mistakes3")], ["5", t("mistakes5")], ["0", t("unlimited")]]}
      />
      <SelectWithCustom
        field="ratingIncrease" custom="ratingIncreaseCustom" customId="increase-custom" inputId="increase-custom-value" selectId="rating-increase"
        label={t("increasePerPuzzle")} min={0} max={1000} unit={t("perPuzzle")}
        options={[["0", t("none")], ["10", t("slow")], ["15", t("normal")], ["25", t("fast")], ["50", t("veryFast")]]}
      />
      <div className="setting-group">
        <label htmlFor="theme-filter-toggle">{t("themeFilter")}</label>
        <ThemeFilter />
      </div>
      <div className="setting-group">
        <label>{t("sound")}</label>
        <Dropdown kind="toggle" toggleId="sound-toggle" panelId="sound-panel" display={<span id="sound-display">{soundLabel}</span>}>
          <label>
            <input type="checkbox" id="sound-moves-cb" checked={form.soundMoves} onChange={(e) => patchForm({ soundMoves: e.target.checked })} />
            <span>{t("soundMoves")}</span>
          </label>
          <label>
            <input type="checkbox" id="sound-effects-cb" checked={form.soundEffects} onChange={(e) => patchForm({ soundEffects: e.target.checked })} />
            <span>{t("soundEffects")}</span>
          </label>
        </Dropdown>
      </div>
    </div>
  );
}
