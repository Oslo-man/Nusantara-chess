import { useEffect, useRef } from "react";
import { formatThemes, hintThemeNames } from "../../lib/puzzles/themes";
import { formatTime } from "../../lib/puzzles/scoring";
import { puzzlePieces } from "./pieces";
import { usePuzzlesCtx } from "./PuzzlesContext";

const MONO = "'JetBrains Mono',monospace";
const labelStyle = { fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em" } as const;

function Highscore() {
  const { t, g } = usePuzzlesCtx();
  const h = g.gameOver && g.gameOver.highscore;
  if (!h) return null;
  const cur = h.current.solved;
  const old = h.existing;
  const wrap = { textAlign: "center", marginTop: "8px" } as const;
  const pair = { display: "flex", justifyContent: "center", gap: "30px", alignItems: "center" } as const;
  let body;
  if (h.isNewHighscore && !old) {
    body = (
      <div style={wrap}>
        <div style={{ color: "var(--accent-red-id)", fontSize: "1rem", marginBottom: "4px" }}>{t("firstHighScore")}</div>
        <div style={{ fontFamily: MONO, fontSize: "1.4rem", color: "var(--accent-green)" }}>{cur + " " + t("solvedCount")}</div>
        <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>{"~" + h.current.maxRating + " Rating"}</div>
      </div>
    );
  } else if (h.isNewHighscore && old) {
    body = (
      <div style={wrap}>
        <div style={{ color: "var(--accent-red-id)", fontSize: "1rem", marginBottom: "8px" }}>{t("newHighScore")}</div>
        <div style={pair}>
          <div style={{ textAlign: "center" }}>
            <div style={{ ...labelStyle, color: "var(--text-secondary)" }}>{t("before")}</div>
            <div style={{ fontFamily: MONO, fontSize: "1.1rem", color: "var(--text-secondary)", textDecoration: "line-through" }}>{old.solved}</div>
          </div>
          <div style={{ color: "var(--accent-red-id)", fontSize: "1.2rem" }}>&#8594;</div>
          <div style={{ textAlign: "center" }}>
            <div style={{ ...labelStyle, color: "var(--accent-red-id)" }}>{t("new_")}</div>
            <div style={{ fontFamily: MONO, fontSize: "1.4rem", color: "var(--accent-green)" }}>{cur}</div>
          </div>
        </div>
      </div>
    );
  } else {
    body = (
      <div style={wrap}>
        <div style={{ fontSize: "0.9rem", color: "var(--text-secondary)", marginBottom: "8px" }}>{t("highScoreForSettings")}</div>
        <div style={pair}>
          <div style={{ textAlign: "center" }}>
            <div style={{ ...labelStyle, color: "var(--text-secondary)" }}>{t("now")}</div>
            <div style={{ fontFamily: MONO, fontSize: "1.1rem", color: "var(--text-primary)" }}>{cur}</div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ ...labelStyle, color: "var(--accent-red-id)" }}>{t("highScore")}</div>
            <div style={{ fontFamily: MONO, fontSize: "1.4rem", color: "var(--accent-green)" }}>{old ? old.solved : cur}</div>
          </div>
        </div>
      </div>
    );
  }
  return <div id="highscore-comparison">{body}</div>;
}

export function GameOverOverlay() {
  const { t, game, g, review, playAgain } = usePuzzlesCtx();
  const o = g.gameOver;
  return (
    <div className={"game-over-overlay" + (o ? " active" : "")} id="game-over">
      <div className="game-over-content">
        <h2>{t("gameOver")}</h2>
        <div className="final-score" id="final-score">{o ? o.score : 0}</div>
        <div className="stats-summary" id="stats-summary">
          {t("puzzleSolved")}
          <br />
          <span style={{ fontSize: "0.9em" }}>{t("highestRating") + (o ? o.highestRating : 0)}</span>
          {o && o.performance !== null && (
            <>
              <br />
              <span style={{ fontSize: "0.9em", color: "var(--accent-red-id)" }}>{"Performance Rating: ~" + o.performance}</span>
            </>
          )}
        </div>
        <button className="btn btn-primary" onClick={() => game?.showReview()}>{t("reviewpuzzle")}</button>{" "}
        <button className="btn btn-secondary" onClick={playAgain}>{t("playAgain")}</button>{" "}
        <button className="btn btn-secondary" onClick={() => { review?.reset(); game?.backToSettings(); }}>{t("settings")}</button>
        <div className="highscore-section" id="highscore-section" style={{ display: o && o.highscore ? "block" : "none" }}>
          <Highscore />
        </div>
      </div>
    </div>
  );
}

export function DailyResultOverlay() {
  const { t, game, g, review } = usePuzzlesCtx();
  const d = g.dailyResult;
  const active = g.screen === "daily" && !!d;
  const wrong = d ? d.attempts - 1 : 0;
  const stars = wrong === 0 ? 3 : wrong <= 2 ? 2 : 1;
  return (
    <div className={"game-over-overlay" + (active ? " active" : "")} id="daily-result">
      <div className="game-over-content">
        <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "8px" }}>{t("dailyPuzzle")}</div>
        <div id="daily-result-content">
          {d && (
            <>
              <div style={{ fontSize: "3rem", marginBottom: "4px" }}>{d.solved ? "\u2713" : "\u2717"}</div>
              <h2 style={{ color: d.solved ? "var(--accent-green)" : "var(--accent-red)", marginBottom: "8px" }}>{d.solved ? t("dailySolved") : t("dailyUnsolved")}</h2>
              {d.solved && <div style={{ fontSize: "2rem", margin: "8px 0" }}>{"\u2605".repeat(stars) + "\u2606".repeat(3 - stars)}</div>}
              <div style={{ color: "var(--text-secondary)", margin: "12px 0" }}>
                Rating: <strong>{d.rating}</strong>
                <br />
                {t("dailyThemes") + formatThemes(d.themes, t)}
                <br />
                {d.solved && (
                  <>
                    {t("dailyTime") + formatTime(d.timeSpent)}
                    <br />
                  </>
                )}
                {d.attempts > 1 ? t("dailyMistakes") + (d.attempts - 1) : t("dailyFirstTry")}
              </div>
            </>
          )}
        </div>
        <button className="btn btn-secondary" onClick={() => game?.showReview()}>{t("viewSolution")}</button>{" "}
        <button className="btn btn-primary" onClick={() => { review?.reset(); game?.backToSettings(); }}>{t("morepuzzle")}</button>
      </div>
    </div>
  );
}

/** Dialog pilih bidak promosi; berlaku untuk papan permainan atau papan ulasan (mana yang sedang menunggu pilihan). */
export function PromotionDialog() {
  const { game, g, review, r, gameBoardEl, reviewBoardEl } = usePuzzlesCtx();
  const ref = useRef<HTMLDivElement>(null);
  const fromReview = !!r.promotion;
  const promo = r.promotion || g.promotion;
  const orientation = fromReview ? r.playerColor : g.playerColor;
  const boardEl = (fromReview ? reviewBoardEl : gameBoardEl).current;

  useEffect(() => {
    if (!promo) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && ref.current.contains(e.target as Node)) return;
      game?.cancelPromotion();
      review?.cancelPromotion();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [promo, game, review]);

  let style: React.CSSProperties | undefined;
  let size = 0;
  if (promo && boardEl) {
    const rect = boardEl.getBoundingClientRect();
    size = rect.width / 8;
    const f = promo.to.charCodeAt(0) - 97;
    const rk = parseInt(promo.to[1], 10) - 1;
    const col = orientation === "b" ? 7 - f : f;
    const row = orientation === "b" ? rk : 7 - rk;
    style = { left: rect.left + col * size - 2, top: rect.top + row * size - 2 };
  }
  const pieces = puzzlePieces();
  const choose = (p: string) => (fromReview ? review?.choosePromotion(p) : game?.choosePromotion(p));
  return (
    <div ref={ref} className={"promotion-dialog" + (promo ? " active" : "")} id="promotion-dialog" style={style}>
      {(["q", "n", "r", "b"] as const).map((p) => (
        <div
          key={p}
          className="promotion-option"
          data-piece={p}
          style={size ? { width: size, height: size } : undefined}
          onClick={(e) => {
            e.stopPropagation();
            choose(p);
          }}
          dangerouslySetInnerHTML={{ __html: promo ? pieces[promo.color + p.toUpperCase()] || "" : "" }}
        />
      ))}
    </div>
  );
}

export function ThemeHintOverlay() {
  const { t, game, g } = usePuzzlesCtx();
  if (!g.themeHintOpen || !g.current) return null;
  const names = hintThemeNames(g.current.themes, g.current.totalMoves, t);
  return (
    <div className="theme-overlay" onClick={() => game?.closeThemeHint()}>
      <div className="theme-overlay-content">
        <h4>{t("puzzleThemesTitle")}</h4>
        <div>
          {names.map((n, i) => (
            <span className="theme-tag" key={i}>{n}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function TempAlert() {
  const { t, game, g } = usePuzzlesCtx();
  if (!g.alert) return null;
  return (
    <div
      onClick={() => game?.dismissAlert()}
      style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}
    >
      <div style={{ background: "var(--bg-panel)", padding: "24px 32px", borderRadius: "8px", textAlign: "center", fontSize: "1.1rem", color: "var(--text-primary)", maxWidth: "80%" }}>
        {t(g.alert.key)}
      </div>
    </div>
  );
}
