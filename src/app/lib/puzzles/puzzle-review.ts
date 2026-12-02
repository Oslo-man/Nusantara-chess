import type { ChessCtor, ChessJs } from "../review/chess-js";
import { soundInfoFromMove } from "./audio";
import type { PuzzleSound } from "./audio";
import { SfAnalyzer } from "./stockfish";
import type { SfSnapshot } from "./stockfish";
import { isPromotionTarget, pieceKey } from "./types";
import type { Board64, Color, FeedbackMsg, PendingPromotion, PieceAnim, PlayedPuzzle, SquareMark } from "./types";

export type ReviewMode = "solution" | "loesung" | "analysis" | "stockfish";
export type ReviewFilter = "all" | "solved" | "failed";
export type ReviewSort = "number" | "rating" | "time" | "attempts";
export type ReviewView = "grid" | "list";

const REVIEW_ANIM_MS = 300;
const OPPONENT_DELAY_MS = 150;
const PLAY_INTERVAL_MS = 800;

export interface SolutionToken {
  /** nomor langkah ("1.") atau "1..." di awal bila hitam melangkah lebih dulu; null bila tak ditampilkan */
  number: string | null;
  san: string;
  black: boolean;
  index: number;
}

export interface ReviewSf {
  status: SfSnapshot["status"];
  lines: Array<{ eval: string; san: string }>;
  evalStr: string | null;
}

export interface ReviewState {
  filter: ReviewFilter;
  sort: ReviewSort;
  view: ReviewView;
  detailOpen: boolean;
  currentIndex: number;
  mode: ReviewMode;
  board: Board64;
  turn: Color;
  playerColor: Color;
  lastMove: SquareMark | null;
  puzzleSolved: boolean;
  solutionVisible: boolean;
  /** jumlah langkah solusi yang sudah dimainkan di papan */
  moveIndex: number;
  hasSolution: boolean;
  solution: SolutionToken[];
  feedback: FeedbackMsg | null;
  analysisIndex: number;
  analysisCount: number;
  sf: ReviewSf;
  playing: boolean;
  anim: PieceAnim | null;
  promotion: PendingPromotion | null;
}

export interface ReviewDeps {
  Chess: ChessCtor;
  sound: PuzzleSound;
  getPlayed: () => PlayedPuzzle[];
  createAnalyzer?: (deps: { onChange: (s: SfSnapshot) => void; playerColor: () => Color }) => Pick<SfAnalyzer, "analyze" | "stop" | "terminate" | "reset">;
}

const EMPTY_BOARD: Board64 = Array.from({ length: 64 }, () => null);
const EMPTY_SF: ReviewSf = { status: null, lines: [], evalStr: null };

function flatten(game: ChessJs): Board64 {
  const rows = game.board();
  const out: Board64 = [];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) out.push(rows[r] && rows[r][f] ? rows[r][f] : null);
  return out;
}

const uciParts = (uci: string) => ({ from: uci.substring(0, 2), to: uci.substring(2, 4), promotion: uci.length > 4 ? uci[4] : undefined });

export function idleReviewState(): ReviewState {
  return {
    filter: "all", sort: "number", view: "grid", detailOpen: false, currentIndex: 0, mode: "solution", board: EMPTY_BOARD, turn: "w",
    playerColor: "w", lastMove: null, puzzleSolved: false, solutionVisible: false, moveIndex: 0, hasSolution: false, solution: [],
    feedback: null, analysisIndex: -1, analysisCount: 0, sf: EMPTY_SF, playing: false, anim: null, promotion: null
  };
}

/** Daftar puzzle terfilter+terurut, dengan indeks asli (nomor "#n" dan pembuka detail memakai indeks asli). */
export function filterPlayed(played: PlayedPuzzle[], filter: ReviewFilter, sort: ReviewSort): Array<{ item: PlayedPuzzle; index: number }> {
  let rows = played.map((item, index) => ({ item, index }));
  if (filter === "solved") rows = rows.filter((r) => r.item.solved);
  else if (filter === "failed") rows = rows.filter((r) => !r.item.solved);
  if (sort === "rating") rows.sort((a, b) => b.item.puzzle.rating - a.item.puzzle.rating);
  else if (sort === "time") rows.sort((a, b) => b.item.timeSpent - a.item.timeSpent);
  else if (sort === "attempts") rows.sort((a, b) => b.item.attempts - a.item.attempts);
  return rows;
}

/** Layar ulasan: daftar hasil, detail puzzle (coba lagi / solusi / analisis bebas / Stockfish). Tanpa DOM. */
export class PuzzleReviewController {
  private listeners = new Set<() => void>();
  private state: ReviewState;
  private game: ChessJs;
  private analysisGame: ChessJs | null = null;
  private history: string[] = [];
  private histMoves: Array<ReturnType<ChessJs["move"]>> = [];
  private moves: string[] = [];
  private startFen = "";
  private analyzer: Pick<SfAnalyzer, "analyze" | "stop" | "terminate" | "reset">;
  private timeouts = new Set<ReturnType<typeof setTimeout>>();
  private playTimer: ReturnType<typeof setInterval> | null = null;
  private animId = 0;
  private token = 0;
  private disposed = false;

  constructor(private deps: ReviewDeps) {
    this.game = new deps.Chess();
    const onChange = (snap: SfSnapshot): void => this.set({ sf: this.toSf(snap) });
    const playerColor = (): Color => this.state.playerColor;
    this.analyzer = deps.createAnalyzer ? deps.createAnalyzer({ onChange, playerColor }) : new SfAnalyzer({ Chess: deps.Chess, playerColor, onChange });
    this.state = idleReviewState();
  }

  private toSf(snap: SfSnapshot): ReviewSf {
    const fen = this.analysisGame ? this.analysisGame.fen() : null;
    const lines = snap.lines.map((l) => {
      const sans: string[] = [];
      if (fen) {
        const tmp = new this.deps.Chess(fen);
        for (const uci of l.moves.slice(0, 10)) {
          const m = tmp.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
          if (!m) break;
          sans.push(m.san);
        }
      }
      return { eval: l.eval, san: (fen ? sans : l.moves.slice(0, 5)).join(" ") };
    });
    return { status: snap.status, lines, evalStr: snap.evalStr };
  }

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };

  getState = (): ReviewState => this.state;

  private set(patch: Partial<ReviewState>): void {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  private after(ms: number, fn: () => void): void {
    const id = setTimeout(() => {
      this.timeouts.delete(id);
      if (!this.disposed) fn();
    }, ms);
    this.timeouts.add(id);
  }

  dispose(): void {
    this.disposed = true;
    this.token++;
    this.stopPlaying();
    this.timeouts.forEach(clearTimeout);
    this.timeouts.clear();
    this.analyzer.terminate();
    this.listeners.clear();
  }

  /** Kembali ke keadaan awal (dipanggil saat permainan baru mulai / kembali ke pengaturan). */
  reset(): void {
    this.token++;
    this.stopPlaying();
    this.analyzer.terminate();
    this.analysisGame = null;
    this.set({ detailOpen: false, promotion: null, anim: null, sf: EMPTY_SF, filter: "all", sort: "number", view: "grid" });
  }

  // ---- daftar ----

  setFilter(filter: ReviewFilter): void {
    this.set({ filter });
  }
  setSort(sort: ReviewSort): void {
    this.set({ sort });
  }
  setView(view: ReviewView): void {
    this.set({ view });
  }

  // ---- detail ----

  private played(index: number): PlayedPuzzle | undefined {
    return this.deps.getPlayed()[index];
  }

  private syncBoard(extra: Partial<ReviewState> = {}): void {
    const g = this.analysisGame || this.game;
    this.set({ board: flatten(g), turn: g.turn(), ...extra });
  }

  private solutionTokens(): SolutionToken[] {
    const tmp = new this.deps.Chess(this.startFen);
    let moveNum = 1;
    let whiteTurn = tmp.turn() === "w";
    const out: SolutionToken[] = [];
    this.moves.forEach((uci, i) => {
      const { from, to, promotion } = uciParts(uci);
      const number = whiteTurn ? moveNum + "." : i === 0 ? "1..." : null;
      const m = tmp.move({ from, to, promotion });
      if (!m) return;
      out.push({ number, san: m.san, black: !whiteTurn, index: i });
      if (!whiteTurn) moveNum++;
      whiteTurn = !whiteTurn;
    });
    return out;
  }

  openDetail(index: number): void {
    const item = this.played(index);
    if (!item) return;
    this.token++;
    this.stopPlaying();
    this.analyzer.stop();
    this.analyzer.reset();
    const p = item.puzzle;
    this.startFen = p.fen;
    this.moves = p.moves.slice();
    this.game = new this.deps.Chess(p.fen);
    this.analysisGame = null;
    this.history = [];
    this.histMoves = [];
    this.set({
      detailOpen: true, currentIndex: index, mode: "solution", playerColor: p.playerColor, lastMove: null, puzzleSolved: false,
      solutionVisible: false, moveIndex: 0, hasSolution: this.moves.length > 0, solution: this.moves.length > 0 ? this.solutionTokens() : [],
      feedback: { key: "findBestMove", type: "neutral" }, analysisIndex: -1, analysisCount: 0, sf: EMPTY_SF, promotion: null, anim: null
    });
    this.syncBoard();
  }

  closeDetail(): void {
    this.token++;
    this.stopPlaying();
    this.analyzer.stop();
    this.set({ detailOpen: false, promotion: null, anim: null });
  }

  /** Posisi pada daftar terfilter: indeks daftar saat ini dan jumlahnya (untuk tombol Sebelumnya/Berikutnya). */
  navPosition(): { pos: number; count: number } {
    const rows = filterPlayed(this.deps.getPlayed(), this.state.filter, this.state.sort);
    return { pos: rows.findIndex((r) => r.index === this.state.currentIndex), count: rows.length };
  }

  prevPuzzle(): void {
    const rows = filterPlayed(this.deps.getPlayed(), this.state.filter, this.state.sort);
    const pos = rows.findIndex((r) => r.index === this.state.currentIndex);
    if (pos > 0) this.openDetail(rows[pos - 1].index);
  }

  nextPuzzle(): void {
    const rows = filterPlayed(this.deps.getPlayed(), this.state.filter, this.state.sort);
    const pos = rows.findIndex((r) => r.index === this.state.currentIndex);
    if (pos >= 0 && pos < rows.length - 1) this.openDetail(rows[pos + 1].index);
  }

  retry(): void {
    this.openDetail(this.state.currentIndex);
  }

  // ---- mode ----

  setMode(mode: ReviewMode): void {
    this.stopPlaying();
    if (mode === "loesung") {
      this.exitAnalysis();
      this.set({ mode, solutionVisible: true, feedback: null, promotion: null });
    } else if (mode === "solution") {
      this.exitAnalysis();
      this.set({
        mode, solutionVisible: false, promotion: null,
        feedback: this.state.puzzleSolved ? { key: "solvedMsg", type: "solved" } : { key: "findBestMove", type: "neutral" }
      });
    } else {
      this.set({ mode, promotion: null });
      this.enterAnalysis(mode === "stockfish");
      this.updateGameOverFeedback();
    }
  }

  private enterAnalysis(withStockfish: boolean): void {
    if (!this.analysisGame) {
      const tmp = new this.deps.Chess(this.startFen);
      const history = [tmp.fen()];
      const moves: Array<ReturnType<ChessJs["move"]>> = [];
      for (let i = 0; i < this.state.moveIndex; i++) {
        const { from, to, promotion } = uciParts(this.moves[i]);
        const m = tmp.move({ from, to, promotion });
        if (!m) break;
        history.push(tmp.fen());
        moves.push(m);
      }
      this.analysisGame = new this.deps.Chess(this.game.fen());
      this.history = history;
      this.histMoves = moves;
      this.set({ analysisIndex: history.length - 1, analysisCount: history.length });
      this.syncBoard({ lastMove: null });
    }
    if (withStockfish && this.analysisGame) this.analyzer.analyze(this.analysisGame.fen());
    else this.analyzer.stop();
  }

  private exitAnalysis(): void {
    this.analyzer.stop();
    this.analyzer.reset();
    this.analysisGame = null;
    this.history = [];
    this.histMoves = [];
    this.set({ analysisIndex: -1, analysisCount: 0 });
    this.syncBoard();
  }

  private updateGameOverFeedback(): void {
    const g = this.analysisGame;
    if (!g) {
      this.set({ feedback: null });
    } else if (g.in_checkmate()) {
      this.set({ feedback: { key: "checkmateMsg", type: "solved" } });
    } else if (g.in_draw() || g.in_stalemate() || g.in_threefold_repetition() || g.insufficient_material()) {
      this.set({ feedback: { key: "drawMsg", type: "solved" } });
    } else {
      this.set({ feedback: null });
    }
  }

  // ---- interaksi papan ----

  get inAnalysis(): boolean {
    return this.state.mode === "analysis" || this.state.mode === "stockfish";
  }

  /** Warna yang boleh digerakkan sekarang (null = papan tak bisa disentuh). */
  get movableColor(): Color | null {
    const s = this.state;
    if (s.promotion || s.anim) return null;
    if (this.inAnalysis) return this.analysisGame ? this.analysisGame.turn() : null;
    if (s.mode === "solution" && s.hasSolution && !s.puzzleSolved && !s.solutionVisible && this.game.turn() === s.playerColor) return s.playerColor;
    return null;
  }

  canPick(idx: number): boolean {
    const c = this.movableColor;
    const p = this.state.board[idx];
    return !!c && !!p && p.color === c;
  }

  legalTargets(from: string): Array<{ to: string; promotion?: string; capture: boolean }> {
    const g = this.analysisGame || this.game;
    const seen = new Set<string>();
    const out: Array<{ to: string; promotion?: string; capture: boolean }> = [];
    for (const m of g.moves({ square: from, verbose: true })) {
      if (seen.has(m.to)) continue;
      seen.add(m.to);
      out.push({ to: m.to, promotion: m.promotion ? "q" : undefined, capture: !!m.captured });
    }
    return out;
  }

  /** Langkah dari papan. "promotion" = perlu pilih bidak; true = dimainkan (atau ditolak dengan umpan balik); false = tak sah. */
  tryMove(from: string, to: string, promotion?: string): "promotion" | boolean {
    return this.inAnalysis ? this.analysisMove(from, to, promotion) : this.solveMove(from, to, promotion);
  }

  choosePromotion(piece: string): void {
    const p = this.state.promotion;
    if (!p) return;
    this.set({ promotion: null });
    this.tryMove(p.from, p.to, piece);
  }

  cancelPromotion(): void {
    if (this.state.promotion) this.set({ promotion: null });
  }

  private promotionNeeded(g: ChessJs, from: string, to: string): boolean {
    const piece = g.get(from);
    return !!piece && isPromotionTarget(piece, to) && g.moves({ square: from, verbose: true }).some((m) => m.to === to && m.flags.includes("p"));
  }

  private wrong(): void {
    this.deps.sound.playWrong();
    this.set({ feedback: { key: "wrongTryAgainMsg", type: "wrong" } });
    this.syncBoard();
  }

  private solveMove(from: string, to: string, promotion?: string): "promotion" | boolean {
    const s = this.state;
    if (s.puzzleSolved || s.solutionVisible || !s.hasSolution) return false;
    const expected = this.moves[s.moveIndex];
    if (!expected) return false;
    const piece = this.game.get(from);
    if (!promotion && piece && this.promotionNeeded(this.game, from, to)) {
      this.set({ promotion: { from, to, color: piece.color } });
      return "promotion";
    }
    const playerUci = from + to;
    const fullUci = playerUci + (promotion || "");
    const isLast = s.moveIndex === this.moves.length - 1;
    const test = this.game.move({ from, to, promotion: promotion || (expected.length > 4 ? expected[4] : undefined) });
    if (!test) {
      this.wrong();
      return true;
    }
    const isMate = this.game.in_checkmate();
    if (fullUci === expected || playerUci === expected.substring(0, 4) || (isLast && isMate)) {
      this.deps.sound.playMove(soundInfoFromMove(test));
      const moveIndex = s.moveIndex + 1;
      const done = moveIndex >= this.moves.length || (isLast && isMate);
      this.set({ moveIndex, lastMove: { from, to }, puzzleSolved: done, feedback: done ? { key: "solvedMsg", type: "solved" } : { key: "findBestMove", type: "neutral" } });
      this.syncBoard();
      if (!done) this.scheduleOpponent(this.token);
    } else {
      this.game.undo();
      this.wrong();
    }
    return true;
  }

  private scheduleOpponent(token: number): void {
    this.after(OPPONENT_DELAY_MS, () => {
      if (token !== this.token) return;
      const uci = this.moves[this.state.moveIndex];
      if (!uci) return;
      const { from, to, promotion } = uciParts(uci);
      const piece = this.game.get(from);
      const apply = (): void => {
        this.game.move({ from, to, promotion });
        const moveIndex = this.state.moveIndex + 1;
        const done = moveIndex >= this.moves.length;
        this.set({ moveIndex, lastMove: { from, to }, anim: null, ...(done ? { puzzleSolved: true, feedback: { key: "solvedMsg", type: "solved" } as FeedbackMsg } : {}) });
        this.syncBoard();
      };
      if (!piece) {
        apply();
        return;
      }
      const anim: PieceAnim = { id: ++this.animId, from, to, pieceKey: pieceKey(piece), duration: REVIEW_ANIM_MS };
      this.set({ anim });
      this.after(anim.duration + 10, () => {
        if (token === this.token) apply();
      });
    });
  }

  private analysisMove(from: string, to: string, promo?: string): "promotion" | boolean {
    const g = this.analysisGame;
    if (!g) return false;
    if (!promo && this.promotionNeeded(g, from, to)) {
      const piece = g.get(from);
      if (piece) this.set({ promotion: { from, to, color: piece.color } });
      return "promotion";
    }
    const move = g.move({ from, to, promotion: promo || undefined });
    if (!move) return false;
    this.deps.sound.playMove(soundInfoFromMove(move));
    this.history = this.history.slice(0, this.state.analysisIndex + 1);
    this.histMoves = this.histMoves.slice(0, this.state.analysisIndex);
    this.history.push(g.fen());
    this.histMoves.push(move);
    this.set({ analysisIndex: this.history.length - 1, analysisCount: this.history.length, lastMove: null });
    this.syncBoard();
    if (this.state.mode === "stockfish") this.analyzer.analyze(g.fen());
    this.updateGameOverFeedback();
    return true;
  }

  // ---- navigasi analisis ----

  private goAnalysis(index: number, soundMove: ReturnType<ChessJs["move"]> | null): void {
    if (this.history.length === 0) return;
    this.analysisGame = new this.deps.Chess(this.history[index]);
    if (soundMove) this.deps.sound.playMove(soundInfoFromMove(soundMove));
    this.set({ analysisIndex: index });
    this.syncBoard({ lastMove: null });
    if (this.state.mode === "stockfish") this.analyzer.analyze(this.analysisGame.fen());
    this.updateGameOverFeedback();
  }

  analysisBack(): void {
    const i = this.state.analysisIndex;
    if (i > 0) this.goAnalysis(i - 1, this.histMoves[i - 1]);
  }
  analysisForward(): void {
    const i = this.state.analysisIndex;
    if (i >= 0 && i < this.history.length - 1) this.goAnalysis(i + 1, this.histMoves[i]);
  }
  analysisStart(): void {
    this.goAnalysis(0, null);
  }
  analysisEnd(): void {
    this.goAnalysis(this.history.length - 1, null);
  }

  // ---- navigasi solusi ----

  private goSolution(count: number): void {
    if (!this.state.solutionVisible) return;
    const target = Math.max(0, Math.min(count, this.moves.length));
    this.game = new this.deps.Chess(this.startFen);
    let last: SquareMark | null = null;
    for (let i = 0; i < target; i++) {
      const { from, to, promotion } = uciParts(this.moves[i]);
      this.game.move({ from, to, promotion });
      last = { from, to };
    }
    this.set({ moveIndex: target, lastMove: last });
    this.syncBoard();
  }

  solutionStart(): void {
    this.goSolution(0);
  }
  solutionEnd(): void {
    this.goSolution(this.moves.length);
  }
  solutionPrev(): void {
    if (this.state.moveIndex > 0) this.goSolution(this.state.moveIndex - 1);
  }
  solutionNext(): void {
    if (this.state.moveIndex < this.moves.length) this.goSolution(this.state.moveIndex + 1);
  }
  solutionTo(index: number): void {
    this.goSolution(index + 1);
  }

  private stopPlaying(): void {
    if (this.playTimer) {
      clearInterval(this.playTimer);
      this.playTimer = null;
    }
    if (this.state.playing) this.set({ playing: false });
  }

  togglePlay(): void {
    if (!this.state.solutionVisible) return;
    if (this.playTimer) {
      this.stopPlaying();
      return;
    }
    if (this.state.moveIndex >= this.moves.length) this.goSolution(0);
    this.set({ playing: true });
    this.playTimer = setInterval(() => {
      if (this.state.moveIndex >= this.moves.length) {
        this.stopPlaying();
        return;
      }
      this.solutionNext();
    }, PLAY_INTERVAL_MS);
  }
}
