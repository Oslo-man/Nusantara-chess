import { getPuzzleThemes, themeFilterLabel } from "../../lib/puzzles/themes";
import { Dropdown } from "./Dropdown";
import { usePuzzlesCtx } from "./PuzzlesContext";

export function ThemeFilter() {
  const { t, form, patchForm } = usePuzzlesCtx();
  const catalog = getPuzzleThemes(t);
  const total = Object.values(catalog).reduce((n, c) => n + Object.keys(c).length, 0);
  const checked = new Set(form.themeFilter);
  const toggle = (key: string) => {
    const next = new Set(checked);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    patchForm({ themeFilter: Array.from(next) });
  };
  return (
    <Dropdown kind="theme" toggleId="theme-filter-toggle" panelId="theme-dropdown-panel" display={<span id="theme-filter-display">{themeFilterLabel(form.themeFilter, total, t)}</span>}>
      <div className="theme-dropdown-scroll">
        <div className="theme-item theme-item-all">
          <button type="button" id="theme-reset-btn" className="theme-reset-btn" onClick={() => patchForm({ themeFilter: [] })}>
            {t("reset")}
          </button>
        </div>
        <div className="theme-match-mode">
          <label>
            <input type="radio" name="theme-match" value="any" checked={!form.themeMatchAll} onChange={() => patchForm({ themeMatchAll: false })} />
            <span>{t("atLeastOneTheme")}</span>
            <span className="info-icon" title={t("atLeastOneThemeTooltip")}>ⓘ</span>
          </label>
          <label>
            <input type="radio" name="theme-match" value="all" checked={form.themeMatchAll} onChange={() => patchForm({ themeMatchAll: true })} />
            <span>{t("allThemesMatch")}</span>
            <span className="info-icon" title={t("allThemesMatchTooltip")}>ⓘ</span>
          </label>
        </div>
        <div id="theme-filter-container">
          {Object.entries(catalog).map(([category, themes]) => (
            <div className="theme-category-group" key={category}>
              <div className="theme-category-label">{category}</div>
              {Object.entries(themes).map(([key, label]) => (
                <label className="theme-item" key={key}>
                  <input type="checkbox" className="theme-checkbox" value={key} checked={checked.has(key)} onChange={() => toggle(key)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Dropdown>
  );
}
