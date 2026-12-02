import type { ReviewState, Cell } from "./review-controller";

const BACK = ["r", "n", "b", "q", "k", "b", "n", "r"];

/** Papan posisi awal untuk render pertama (sebelum controller siap). */
export function startBoard(): Array<Array<Cell | null>> {
  const row = (color: "w" | "b", types: string[]) => types.map((type) => ({ type, color }) as Cell);
  const pawns = (color: "w" | "b") => new Array(8).fill(null).map(() => ({ type: "p", color }) as Cell);
  const empty = () => new Array(8).fill(null) as Array<Cell | null>;
  return [row("b", BACK), pawns("b"), empty(), empty(), empty(), empty(), pawns("w"), row("w", BACK)];
}

export const IDLE_STATE: ReviewState = {
  tab: "import", selectListed: false, flipped: false, board: startBoard(), fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", turn: "w",
  lastMove: null, curId: 0, ply: 0, curMain: true, rev: 0, loadedMode: false, liveBadge: null, judge: null, best: "—", pv: "", depthText: "",
  evalState: { cp: 0 }, arrows: null, settings: { autoAnalyze: true, showArrow: true, arrowCount: 3, autoPlaySpeed: 1200 }, autoPlaying: false,
  report: null, evals: null, meta: null, importedGame: false, progress: 0, loadingFmt: "PGN", anim: null, engineStatus: "", toast: null,
  importError: null, importKind: "chesscom", depthMode: "16", customDepth: 18, archive: null, promo: null, scrollKey: 0
};
