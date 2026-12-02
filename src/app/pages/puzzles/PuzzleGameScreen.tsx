import { useEffect, useRef, useState } from "react";
import { PuzzleBoard } from "./PuzzleBoard";
import { usePuzzlesCtx } from "./PuzzlesContext";

const TIMER_COLOR = { "": "var(--accent-red-id)", "countdown-warning": "var(--accent-warning)", "countdown-critical": "var(--accent-red)" } as const;

export function PuzzleGameScreen() {
  const { t, game, g, gameBoardEl } = usePuzzlesCtx();
  const [inputVisible, setInputVisible] = useState(false);
  const [text, setText] = useState("");
  const [shake, setShake] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const active = g.screen === "game";

  // Puzzle baru / sesi baru: kolom ketik ditutup.
  useEffect(() => {
    setInputVisible(false);
    setText("");
  }, [g.current && g.current.id, g.screen]);

  // Pintasan keyboard: spasi = lanjut (bila tombol tampil), huruf/angka = buka kolom ketik.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!g.active || !game) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && el.tagName === "SELECT") return;
      if (e.code === "Space" && g.skipVisible) {
        e.preventDefault();
        game.skipPuzzle();
        return;
      }
      if (/^[a-zA-Z0-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        setInputVisible(true);
        inputRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [game, g.active, g.skipVisible]);

  const hide = () => {
    setInputVisible(false);
    setText("");
    inputRef.current?.blur();
  };
  const submit = () => {
    const v = text.trim();
    if (!v || !game) return hide();
    if (game.submitMoveText(v)) hide();
    else {
      setShake(true);
      setTimeout(() => setShake(false), 400);
    }
  };

  const mm = Math.floor(g.timeLeft / 60);
  const ss = g.timeLeft % 60;
  const timeText = g.timeLimit === 0 ? "\u221e" : mm + ":" + (ss < 10 ? "0" : "") + ss;
  const maxErrors = g.maxErrors === 0 ? "\u221e" : g.maxErrors;
  const fb = g.feedback;
  const noop = () => undefined;

  return (
    <div id="game-screen" className={"screen" + (active ? " active" : "")}>
      <div className="game-container">
        <div className="board-section">
          <div className="board-wrapper">
            <PuzzleBoard
              id="board"
              className={"board" + (g.boardShaking ? " shake" : "")}
              board={g.board}
              orientation={g.playerColor}
              lastMove={g.lastMove}
              hintSquare={g.hintSquare}
              anim={g.anim}
              movableColor={game && game.canMove ? g.playerColor : null}
              legalTargets={(from) => (game ? game.legalTargets(from) : [])}
              onMove={(from, to) => (game ? game.tryMove(from, to) : noop())}
              elRef={gameBoardEl}
            />
          </div>
          <div className={"turn-indicator " + (g.turn === "w" ? "white" : "black")} id="turn-indicator" />
        </div>
        <div className="side-panel">
          <div className="stats-grid">
            <div className="stat-box">
              <div className="stat-label">{t("time")}</div>
              <div className={"stat-value time" + (g.timerClass ? " " + g.timerClass : "")} id="timer" style={g.timeLimit === 0 ? undefined : { color: TIMER_COLOR[g.timerClass] }}>
                {timeText}
              </div>
            </div>
            <div className="stat-box">
              <div className="stat-label">{t("solved")}</div>
              <div className={"stat-value solved" + (g.solvedPulse ? " pulse" : "")} id="solved">{g.solved}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">{t("mistakesLabel")}</div>
              <div className="stat-value errors" id="errors">{g.errors + "/" + maxErrors}</div>
            </div>
            <div className="stat-box" style={g.showRating ? undefined : { display: "none" }}>
              <div className="stat-label">{t("rating")}</div>
              <div className="stat-value rating" id="current-rating">{g.rating}</div>
            </div>
          </div>
          <div className="progress-section" style={{ display: "none" }}>
            <div className="progress-label">{t("puzzleProgress")}</div>
            <div className="progress-bar">
              <div className="progress-fill" id="progress-fill" style={{ width: g.progress + "%" }} />
            </div>
          </div>
          <div className={"feedback " + fb.type} id="feedback">{t(fb.key) + (fb.suffix || "")}</div>
          <div className={"move-input-container" + (inputVisible ? " visible" : "")}>
            <input
              ref={inputRef}
              type="text"
              id="move-input"
              className={shake ? "shake" : undefined}
              placeholder={t("moveInputPlaceholder")}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submit();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  hide();
                }
              }}
            />{" "}
            <button className="btn-move-submit" onClick={submit}>↵</button>
          </div>
          <button className="btn btn-skip" id="skip-btn" onClick={() => game?.skipPuzzle()} style={{ display: g.skipVisible ? "block" : "none" }}>
            {t("continue_")}
          </button>
          <div className="help-buttons">
            <button className="help-btn" id="help-themes-btn" style={g.showThemeHint ? undefined : { display: "none" }} onClick={() => game?.openThemeHint()}>
              <span>{t("themesHintBtn")}</span>
            </button>
            <button className="help-btn" id="help-piece-btn" style={g.showPieceHint ? undefined : { display: "none" }} onClick={() => void game?.showPieceHint()}>
              <span className="help-icon">♟</span>
              <span>{t("showPieceBtn")}</span>
            </button>
          </div>
          <button className="btn btn-secondary btn-end-game" onClick={() => game?.endGame()}>{t("endGame")}</button>
        </div>
      </div>
    </div>
  );
}
