import { filterPlayed } from "../../lib/puzzles/puzzle-review";
import type { ReviewFilter, ReviewSort, ReviewView } from "../../lib/puzzles/puzzle-review";
import { formatTime } from "../../lib/puzzles/scoring";
import { formatThemes } from "../../lib/puzzles/themes";
import { MiniBoard } from "./MiniBoard";
import { usePuzzlesCtx } from "./PuzzlesContext";

export function ReviewScreen() {
  const { t, game, review, g, r, playAgain } = usePuzzlesCtx();
  const active = g.screen === "review";
  const played = game ? game.played : [];
  const solvedCount = played.filter((p) => p.solved).length;
  const rows = active ? filterPlayed(played, r.filter, r.sort) : [];
  const on = (cond: boolean) => (cond ? " active" : "");
  const filters: Array<[ReviewFilter, string]> = [["all", t("filterAll")], ["solved", "\u2713"], ["failed", "\u2717"]];
  const sorts: Array<[ReviewSort, string, string]> = [["number", "#", "byNumber"], ["rating", "\u2605", "byRating"], ["time", "\u23f1", "byTime"], ["attempts", "\u21bb", "byAttempts"]];
  const views: Array<[ReviewView, string, string]> = [["grid", "\u25a6", "gridView"], ["list", "\u2630", "listView"]];

  return (
    <div id="review-screen" className={"screen" + (active ? " active" : "")}>
      <div className="review-container">
        <div className="review-header">
          <h2>{t("puzzleOverview")}</h2>
          <div className="review-stats">
            <div className="review-stat"><span className="review-stat-label">{t("total")}</span><span className="review-stat-value" id="review-total">{played.length}</span></div>
            <div className="review-stat"><span className="review-stat-label">{t("reviewSolved")}</span><span className="review-stat-value solved" id="review-solved">{solvedCount}</span></div>
            <div className="review-stat"><span className="review-stat-label">{t("reviewUnsolved")}</span><span className="review-stat-value failed" id="review-failed">{played.length - solvedCount}</span></div>
          </div>
        </div>
        <div className="review-controls">
          <div className="review-filters">
            {filters.map(([f, label]) => (
              <button key={f} className={"review-filter-btn" + on(r.filter === f)} data-filter={f} onClick={() => review?.setFilter(f)}>{label}</button>
            ))}
          </div>
          <div className="review-sort">
            {sorts.map(([s, label, key]) => (
              <button key={s} className={"review-sort-btn" + on(r.sort === s)} data-sort={s} title={t(key)} onClick={() => review?.setSort(s)}>{label}</button>
            ))}
          </div>
          <div className="review-views">
            {views.map(([v, label, key]) => (
              <button key={v} className={"review-view-btn" + on(r.view === v)} data-view={v} title={t(key)} onClick={() => review?.setView(v)}>{label}</button>
            ))}
          </div>
        </div>
        <div className="review-content" id="review-content">
          {active && rows.length === 0 && <div style={{ textAlign: "center", color: "var(--text-secondary)", padding: "40px" }}>{t("nopuzzleFound")}</div>}
          {active && rows.length > 0 && r.view === "list" && (
            <div className="review-list">
              {rows.map(({ item, index }) => {
                const p = item.puzzle;
                const attempts = item.attempts === 0 ? t("attempts0") : item.attempts === 1 ? t("attempt1") : item.attempts + " " + t("attemptsN");
                const cls = item.solved ? "solved" : "failed";
                return (
                  <div key={index} className={"review-list-item " + cls} onClick={() => review?.openDetail(index)}>
                    <MiniBoard fen={p.fen} flipped={p.playerColor === "b"} variant="list" />
                    <span className="review-item-number">{"#" + (index + 1)}</span>
                    <span className="review-item-status">{item.solved ? "\u2713" : "\u2717"}</span>
                    <span className="review-item-rating">{p.rating}</span>
                    <div className="review-item-info">
                      <span className="review-item-themes">{formatThemes(p.themes, t)}</span>
                      <span className="review-item-stats">{attempts + " \u2022 " + formatTime(item.timeSpent)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {active && rows.length > 0 && r.view === "grid" && (
            <div className="review-grid">
              {rows.map(({ item, index }) => {
                const p = item.puzzle;
                const cls = item.solved ? "solved" : "failed";
                return (
                  <div key={index} className={"review-grid-item " + cls} onClick={() => review?.openDetail(index)}>
                    <MiniBoard fen={p.fen} flipped={p.playerColor === "b"} variant="grid" />
                    <div className="review-grid-info">
                      <span>{p.rating}</span>
                      <span>{formatTime(item.timeSpent)}</span>
                      <span className={"review-grid-attempts " + cls}>{item.attempts}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="review-back-section">
          <button className="btn btn-secondary" onClick={playAgain}>{t("playAgain")}</button>
          <button className="btn btn-secondary" onClick={() => { review?.reset(); game?.backToSettings(); }}>{t("settings")}</button>
        </div>
      </div>
    </div>
  );
}
