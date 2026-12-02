import { createContext, useContext } from "react";
import type { Translate, PuzzleLang } from "../../lib/puzzles/i18n";
import type { PuzzleGameController, GameState } from "../../lib/puzzles/puzzle-game";
import type { PuzzleReviewController, ReviewState } from "../../lib/puzzles/puzzle-review";
import type { SetupForm } from "../../lib/puzzles/settings-store";
import type { MutableRefObject } from "react";

export interface PuzzlesCtx {
  t: Translate;
  lang: PuzzleLang;
  game: PuzzleGameController | null;
  g: GameState;
  review: PuzzleReviewController | null;
  r: ReviewState;
  form: SetupForm;
  patchForm: (patch: Partial<SetupForm>) => void;
  resetForm: () => void;
  formEpoch: number;
  startGame: () => void;
  startDaily: () => void;
  playAgain: () => void;
  gameBoardEl: MutableRefObject<HTMLDivElement | null>;
  reviewBoardEl: MutableRefObject<HTMLDivElement | null>;
}

export const PuzzlesContext = createContext<PuzzlesCtx | null>(null);

export function usePuzzlesCtx(): PuzzlesCtx {
  const c = useContext(PuzzlesContext);
  if (!c) throw new Error("PuzzlesContext tidak tersedia");
  return c;
}
