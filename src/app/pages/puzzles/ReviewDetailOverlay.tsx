import { evalToPercent, formatTime } from "../../lib/puzzles/scoring";
import { formatThemes } from "../../lib/puzzles/themes";
import type { ReviewMode } from "../../lib/puzzles/puzzle-review";
import { NavIcon } from "../../components/NavIcons";
import { PuzzleBoard } from "./PuzzleBoard";
import { usePuzzlesCtx } from "./PuzzlesContext";

export function ReviewDetailOverlay() {
  const { t, game, review, r, reviewBoardEl } = usePuzzlesCtx();
  const item = game ? game.played[r.currentIndex] : undefined;
  const p = item ? item.puzzle : null;
  const nav = review && r.detailOpen ? review.navPosition() : { pos: 0, count: 0 };
  const stockfish = r.mode === "stockfish";
  const inAnalysis = r.mode === "analysis" || stockfish;
  const hidden = (v: boolean) => (v ? "" : " hidden");
  const modeCls = (m: ReviewMode) => "review-mode-btn" + (r.mode === m ? " active" : "");
  const fb = r.feedback;
  const evalStr = r.sf.evalStr;
  const pct = evalStr ? evalToPercent(evalStr) : 50;
  const sfStatus = r.sf.status ? ("key" in r.sf.status ? t(r.sf.status.key) : r.sf.status.text) : "";
  const atStart = r.analysisIndex <= 0;
  const atEnd = r.analysisCount === 0 || r.analysisIndex >= r.analysisCount - 1;

  return (
    <div className={"review-detail-overlay" + (r.detailOpen ? " active" : "")} id="review-detail">
      <div className="review-detail-content">
        <div className="review-detail-header">
          <div className="review-detail-title">
            <h3 id="review-detail-title">{"Puzzle #" + (r.currentIndex + 1)}</h3>
            <span className={"review-detail-status " + (item && item.solved ? "solved" : "failed")} id="review-detail-status">
              {item && item.solved ? t("reviewSolvedStatus") : t("reviewUnsolvedStatus")}
            </span>
          </div>
          <button className="review-detail-close" onClick={() => review?.closeDetail()}>✕</button>
        </div>
        <div className="review-detail-body">
          <div className={"review-detail-board-section" + (stockfish ? " with-eval" : "")} id="review-detail-board-section">
            <div className={"eval-bar" + hidden(stockfish)} id="eval-bar">
              <div className="eval-bar-fill" id="eval-bar-fill" style={{ height: pct + "%" }} />
              <div
                className="eval-bar-text"
                id="eval-bar-text"
                style={pct >= 50 ? { top: "auto", bottom: "4px", color: "#333" } : { top: "4px", bottom: "auto", color: "#ccc" }}
              >
                {evalStr || "0.0"}
              </div>
            </div>
            <div className="review-board-col">
              <PuzzleBoard
                id="review-board"
                board={r.board}
                orientation={r.playerColor}
                lastMove={r.lastMove}
                anim={r.anim}
                movableColor={review ? review.movableColor : null}
                legalTargets={(from) => (review ? review.legalTargets(from) : [])}
                onMove={(from, to) => review?.tryMove(from, to)}
                elRef={reviewBoardEl}
              />
              <div className={"review-turn-indicator " + (r.turn === "w" ? "white" : "black")} id="review-turn-indicator" />
            </div>
          </div>
          <div className="review-detail-info">
            <div className={"stockfish-panel" + hidden(stockfish)} id="stockfish-panel">
              <div className="stockfish-status" id="sf-status">{sfStatus}</div>
              <div className="stockfish-variants" id="sf-variants">
                {r.sf.lines.map((l, i) => (
                  <div className="stockfish-variant" key={i}>
                    <span className={"sf-eval " + (l.eval.startsWith("+") ? "positive" : l.eval.startsWith("-") ? "negative" : "neutral")}>{i + 1 + ". " + l.eval}</span>
                    <span className="sf-moves">{l.san}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className={"analysis-controls" + hidden(inAnalysis)} id="analysis-controls">
              <div className="analysis-playback">
                <button disabled={atStart} title={t("goToStart")} onClick={() => review?.analysisStart()}><NavIcon name="first" /></button>
                <button disabled={atStart} title={t("back")} onClick={() => review?.analysisBack()}><NavIcon name="prev" /></button>
                <button disabled={atEnd} title={t("forward")} onClick={() => review?.analysisForward()}><NavIcon name="next" /></button>
                <button disabled={atEnd} title={t("goToEnd")} onClick={() => review?.analysisEnd()}><NavIcon name="last" /></button>
              </div>
            </div>
            <div className="review-mode-buttons" id="review-mode-buttons">
              {r.hasSolution && <button className={modeCls("solution")} id="mode-btn-solution" onClick={() => review?.retry()}>{t("retry")}</button>}
              {r.hasSolution && <button className={modeCls("loesung")} id="mode-btn-loesung" onClick={() => review?.setMode("loesung")}>{t("solution")}</button>}
              <button className={modeCls("analysis")} id="mode-btn-analysis" onClick={() => review?.setMode("analysis")}>{t("analysis")}</button>
              <button className={modeCls("stockfish")} id="mode-btn-stockfish" onClick={() => review?.setMode("stockfish")}>Stockfish</button>
            </div>
            <div className="review-puzzle-info">
              <p><span className="label">{t("attemptsLabel")}</span> <span id="review-detail-attempts">{item ? item.attempts : 1}</span></p>{" "}
              <p><span className="label">{t("timeLabel")}</span> <span id="review-detail-time">{formatTime(item ? item.timeSpent : 0)}</span></p>{" "}
              <p><span className="label">{t("ratingLabel")}</span> <span id="review-detail-rating">{p ? p.rating : 1200}</span></p>
              <p><span className="label">{t("themesLabel")}</span> <span id="review-detail-themes">{p ? formatThemes(p.themes, t) : "-"}</span></p>
              <p>
                <a id="review-lichess-link" href={p ? "https://lichess.org/training/" + p.id : "#"} target="_blank" rel="noreferrer" className="review-lichess-link">
                  {t("puzzleOnLichess")}
                </a>
              </p>
            </div>
            <div className={"review-feedback" + (fb ? " " + fb.type : "")} id="review-feedback">{fb ? t(fb.key) + (fb.suffix || "") : ""}</div>
            <div className={"review-solution" + hidden(r.mode === "loesung")} id="review-solution">
              <div className="review-solution-content">
                <div className="review-solution-moves" id="review-solution-moves">
                  {r.solution.map((m) => (
                    <span key={m.index}>
                      {m.number && <span style={{ color: "var(--text-secondary)" }}>{m.number}</span>}{m.number ? " " : ""}
                      <span
                        className={"review-solution-move" + (m.black ? " black-move" : "") + (m.index === r.moveIndex - 1 ? " current" : "")}
                        data-move={m.index}
                        onClick={() => r.solutionVisible && review?.solutionTo(m.index)}
                      >
                        {m.san}
                      </span>{" "}
                    </span>
                  ))}
                </div>
                <div className="review-playback">
                  <button title={t("goToStart")} onClick={() => review?.solutionStart()}><NavIcon name="first" /></button>
                  <button title={t("back")} onClick={() => review?.solutionPrev()}><NavIcon name="prev" /></button>
                  <button title={t("forward")} onClick={() => review?.solutionNext()}><NavIcon name="next" /></button>
                  <button title={t("goToEnd")} onClick={() => review?.solutionEnd()}><NavIcon name="last" /></button>
                  <button title={t("play")} id="review-play-btn" onClick={() => review?.togglePlay()}><NavIcon name="play" /></button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="review-detail-nav">
          <button className="review-nav-btn" id="review-prev-btn" disabled={nav.pos <= 0} onClick={() => review?.prevPuzzle()}>{t("previous")}</button>
          <button className="review-nav-btn" id="review-next-btn" disabled={nav.pos >= nav.count - 1} onClick={() => review?.nextPuzzle()}>{t("next")}</button>
        </div>
      </div>
    </div>
  );
}
