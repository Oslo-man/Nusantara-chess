import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AuthGateOverlay } from "../../components/AuthGateOverlay";
import { useAuthGate, useSiteNav } from "../../lib/auth";
import { useRuntime } from "../../lib/runtime";
import { usePuzzleT } from "../../lib/puzzles/i18n";
import { DEFAULT_FORM, clearForm, loadForm, saveForm } from "../../lib/puzzles/settings-store";
import type { SetupForm } from "../../lib/puzzles/settings-store";
import { GameOverOverlay, DailyResultOverlay, PromotionDialog, TempAlert, ThemeHintOverlay } from "./Overlays";
import { PuzzleGameScreen } from "./PuzzleGameScreen";
import { PuzzlesContext } from "./PuzzlesContext";
import type { PuzzlesCtx } from "./PuzzlesContext";
import { ReviewDetailOverlay } from "./ReviewDetailOverlay";
import { ReviewScreen } from "./ReviewScreen";
import { SetupScreen } from "./SetupScreen";
import { usePuzzles } from "./usePuzzles";

/** Halaman Puzzle (React murni): state di controller `lib/puzzles/*`, tampilan hanya merender state itu. */
export function PuzzlesPage() {
  const runtime = useRuntime(["chessJs"]);
  const gate = useAuthGate(runtime);
  const ready = gate.status === "ready";
  useSiteNav(ready, gate.user);
  const { t, lang } = usePuzzleT();
  const { game, review, g, r } = usePuzzles(ready);
  const [form, setForm] = useState<SetupForm>(() => loadForm());
  const [formEpoch, setFormEpoch] = useState(0);
  const gameBoardEl = useRef<HTMLDivElement | null>(null);
  const reviewBoardEl = useRef<HTMLDivElement | null>(null);

  const patchForm = useCallback((patch: Partial<SetupForm>) => setForm((f) => ({ ...f, ...patch })), []);
  const resetForm = useCallback(() => {
    clearForm();
    setForm({ ...DEFAULT_FORM, themeFilter: [] });
    setFormEpoch((n) => n + 1);
  }, []);

  const startGame = useCallback(() => {
    if (!game) return;
    saveForm(form);
    review?.reset();
    void game.startGame(form);
  }, [game, review, form]);
  const startDaily = useCallback(() => {
    if (!game) return;
    review?.reset();
    void game.startDaily(form);
  }, [game, review, form]);
  const playAgain = useCallback(() => {
    if (!game) return;
    review?.reset();
    void game.playAgain(form);
  }, [game, review, form]);

  useEffect(() => {
    document.title = t("pageTitle");
    return () => {
      document.documentElement.lang = lang;
    };
  }, [t, lang]);

  const ctx = useMemo<PuzzlesCtx>(
    () => ({ t, lang, game, g, review, r, form, patchForm, resetForm, formEpoch, startGame, startDaily, playAgain, gameBoardEl, reviewBoardEl }),
    [t, lang, game, g, review, r, form, patchForm, resetForm, formEpoch, startGame, startDaily, playAgain]
  );

  return (
    <PuzzlesContext.Provider value={ctx}>
      <AuthGateOverlay hidden={ready} status={gate.status === "offline" ? "offline" : "checking"} onRetry={gate.retry} />
      <SetupScreen />
      <PuzzleGameScreen />
      <GameOverOverlay />
      <DailyResultOverlay />
      <PromotionDialog />
      <ReviewScreen />
      <ReviewDetailOverlay />
      <ThemeHintOverlay />
      <TempAlert />
    </PuzzlesContext.Provider>
  );
}
