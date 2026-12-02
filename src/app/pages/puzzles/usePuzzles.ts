import { useEffect, useState, useSyncExternalStore } from "react";
import { PuzzleAudio } from "../../lib/puzzles/audio";
import { PuzzleGameController, idleGameState } from "../../lib/puzzles/puzzle-game";
import type { GameState } from "../../lib/puzzles/puzzle-game";
import { PuzzleReviewController, idleReviewState } from "../../lib/puzzles/puzzle-review";
import type { ReviewState } from "../../lib/puzzles/puzzle-review";
import { getApi } from "../../lib/runtime";
import { getChessCtor } from "../../lib/review/chess-js";
import type { PuzzleApi } from "../../lib/puzzles/types";

// Dibaca saat dipanggil: skrip bersama dimuat setelah halaman tampil.
const lazyApi: PuzzleApi = {
  nextPuzzle: (f) => getApi().nextPuzzle(f),
  dailyPuzzle: () => getApi().dailyPuzzle(),
  submitPuzzleMove: (id, from, to, promo) => getApi().submitPuzzleMove(id, from, to, promo),
  puzzleHint: (id) => getApi().puzzleHint(id)
};

const IDLE_GAME = idleGameState();
const IDLE_REVIEW = idleReviewState();
const noopSubscribe = () => () => undefined;

interface Pair {
  game: PuzzleGameController;
  review: PuzzleReviewController;
}

/** Controller permainan + ulasan puzzle sebagai store React (dibuat setelah chess.js & API siap). */
export function usePuzzles(runtimeReady: boolean): { game: PuzzleGameController | null; review: PuzzleReviewController | null; g: GameState; r: ReviewState } {
  const [pair, setPair] = useState<Pair | null>(null);
  useEffect(() => {
    if (!runtimeReady) return;
    const Chess = getChessCtor();
    const sound = new PuzzleAudio(() => {
      const s = game.currentSettings;
      return { moves: s.soundMoves, effects: s.soundEffects };
    });
    const game: PuzzleGameController = new PuzzleGameController({ api: lazyApi, Chess, sound });
    const review = new PuzzleReviewController({ Chess, sound, getPlayed: () => game.played });
    setPair({ game, review });
    return () => {
      game.dispose();
      review.dispose();
      sound.dispose();
      setPair(null);
    };
  }, [runtimeReady]);
  const g = useSyncExternalStore(pair ? pair.game.subscribe : noopSubscribe, pair ? pair.game.getState : () => IDLE_GAME, () => IDLE_GAME);
  const r = useSyncExternalStore(pair ? pair.review.subscribe : noopSubscribe, pair ? pair.review.getState : () => IDLE_REVIEW, () => IDLE_REVIEW);
  return { game: pair ? pair.game : null, review: pair ? pair.review : null, g, r };
}
