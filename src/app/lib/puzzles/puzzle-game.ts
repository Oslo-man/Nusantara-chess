import type { ChessCtor, ChessJs, JsMove } from "../review/chess-js";
import { soundInfoFromMove } from "./audio";
import type { PuzzleSound } from "./audio";
import { parseMoveInput } from "./move-input";
import { calculatePerformanceRating } from "./scoring";
import type { PerformanceResult } from "./scoring";
import { dailySettings, resolveSettings, saveAndCompareHighscore } from "./settings-store";
import type { GameSettings, HighscoreResult, SetupForm } from "./settings-store";
import { isPromotionTarget, pieceKey } from "./types";
import type { Board64, Color, FeedbackMsg, PendingPromotion, PieceAnim, PlayedPuzzle, PuzzleApi, PuzzleInfo, PuzzleSessionResponse, SquareMark } from "./types";

export const ANIMATION = {
  SHAKE_DURATION: 400,
  PULSE_DURATION: 300,
  END_GAME_DELAY: 3000,
  ALERT_AUTO_CLOSE: 3000,
  DAILY_RESULT_DELAY: 1200
} as const;

const TIMER_WARNING = 30;
const TIMER_CRITICAL = 10;
const MAX_LOAD_RETRIES = 10;

export type Screen = "setup" | "game" | "daily" | "review";

export interface GameOverView {
  score: number;
  highestRating: number;
  /** null bila kurang dari 3 puzzle dinilai */
  performance: number | null;
  /** tidak ada di mode harian */
  highscore: (HighscoreResult & { current: { solved: number; maxRating: number } }) | null;
}

export interface DailyResultView {
  solved: boolean;
  rating: number;
  themes: string;
  timeSpent: number;
  attempts: number;
}

export interface GameState {
  screen: Screen;
  gameOver: GameOverView | null;
  dailyResult: DailyResultView | null;
  board: Board64;
  turn: Color;
  playerColor: Color;
  lastMove: SquareMark | null;
  hintSquare: string | null;
  feedback: FeedbackMsg;
  solved: number;
  errors: number;
  maxErrors: number;
  timeLeft: number;
  timeLimit: number;
  timerClass: "" | "countdown-warning" | "countdown-critical";
  rating: number;
  showRating: boolean;
  showThemeHint: boolean;
  showPieceHint: boolean;
  progress: number;
  skipVisible: boolean;
  boardShaking: boolean;
  solvedPulse: boolean;
  /** sesi sedang aktif dan menerima langkah */
  active: boolean;
  daily: boolean;
  anim: PieceAnim | null;
  promotion: PendingPromotion | null;
  themeHintOpen: boolean;
  /** pesan sementara (kunci terjemahan); `id` berubah tiap pesan baru */
  alert: { id: number; key: string } | null;
  current: PuzzleInfo | null;
}

export interface PuzzleGameDeps {
  api: PuzzleApi;
  Chess: ChessCtor;
  sound: PuzzleSound;
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  now?: () => number;
  random?: () => number;
}

const EMPTY_BOARD: Board64 = Array.from({ length: 64 }, () => null);

function flatten(game: ChessJs): Board64 {
  const rows = game.board();
  const out: Board64 = [];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) out.push(rows[r] && rows[r][f] ? rows[r][f] : null);
  return out;
}

export function idleGameState(): GameState {
  return {
    screen: "setup", gameOver: null, dailyResult: null, board: EMPTY_BOARD, turn: "w", playerColor: "w", lastMove: null, hintSquare: null,
    feedback: { key: "findBestMove", type: "neutral" }, solved: 0, errors: 0, maxErrors: 3, timeLeft: 0, timeLimit: 0, timerClass: "",
    rating: 1400, showRating: true, showThemeHint: true, showPieceHint: true, progress: 0, skipVisible: false, boardShaking: false,
    solvedPulse: false, active: false, daily: false, anim: null, promotion: null, themeHintOpen: false, alert: null, current: null
  };
}

/** Inti permainan puzzle: pengaturan sesi, timer, validasi langkah lewat server, petunjuk, dan hasil. Tanpa DOM. */
export class PuzzleGameController {
  private game: ChessJs;
  private settings: GameSettings;
  private listeners = new Set<() => void>();
  private state: GameState;
  private timer: ReturnType<typeof setInterval> | null = null;
  private timeouts = new Set<ReturnType<typeof setTimeout>>();
  private sessionId: string | null = null;
  private serverBusy = false;
  private moveIndex = 1;
  private totalMoves = 0;
  private startedAt = 0;
  private attempts = 0;
  private wrongMoves: PlayedPuzzle["wrongMoves"] = [];
  private uniqueErrors = new Set<string>();
  private usedThemeHint = false;
  private usedPieceHint = false;
  private performance: PerformanceResult[] = [];
  private usedPuzzles = new Set<string>();
  private lastSoundTime: number | null = null;
  private token = 0;
  private alertId = 0;
  private animId = 0;
  private disposed = false;
  private _played: PlayedPuzzle[] = [];
  private form: SetupForm | null = null;
  private ending = false;

  constructor(private deps: PuzzleGameDeps) {
    this.game = new deps.Chess();
    this.settings = resolveSettings(
      {
        timeLimit: "300", timeLimitCustom: 5, startRating: "1400", startRatingCustom: 1400, maxErrors: "3", maxErrorsCustom: 3,
        ratingIncrease: "15", ratingIncreaseCustom: 15, soundMoves: true, soundEffects: true, themeFilter: [], themeMatchAll: false,
        bonusTime: "0", bonusTimeCustom: 0, errorBehavior: "retry", tipstemas: true, tipsPiece: true, colorChoice: "mixed",
        showRating: "1", pieceCountMin: 3, pieceCountMax: 32
      },
      deps.random
    );
    this.state = idleGameState();
  }

  // ---- store ----

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };

  getState = (): GameState => this.state;

  private set(patch: Partial<GameState>): void {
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

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => this.after(ms, resolve));
  }

  private now(): number {
    return this.deps.now ? this.deps.now() : Date.now();
  }

  /** Puzzle yang sudah dimainkan sesi ini (untuk layar ulasan). */
  get played(): PlayedPuzzle[] {
    return this._played;
  }

  get currentSettings(): GameSettings {
    return this.settings;
  }

  dispose(): void {
    this.disposed = true;
    this.token++;
    this.clearTimer();
    this.timeouts.forEach(clearTimeout);
    this.timeouts.clear();
    this.listeners.clear();
  }

  private syncBoard(extra: Partial<GameState> = {}): void {
    this.set({ board: flatten(this.game), turn: this.game.turn(), ...extra });
  }

  private flash(key: "boardShaking" | "solvedPulse", ms: number): void {
    this.set({ [key]: true } as Partial<GameState>);
    this.after(ms, () => this.set({ [key]: false } as Partial<GameState>));
  }

  private showAlert(key: string): void {
    const id = ++this.alertId;
    this.set({ alert: { id, key } });
    this.after(ANIMATION.ALERT_AUTO_CLOSE, () => {
      if (this.state.alert && this.state.alert.id === id) this.set({ alert: null });
    });
  }

  dismissAlert(): void {
    this.set({ alert: null });
  }

  private setFeedback(key: string, type: FeedbackMsg["type"], suffix?: string): void {
    this.set({ feedback: { key, type, suffix } });
  }

  // ---- hubungan dengan papan ----

  get canMove(): boolean {
    return this.state.active && this.game.turn() === this.state.playerColor && !this.state.promotion;
  }

  pieceAt(sq: string) {
    return this.game.get(sq);
  }

  canPick(idx: number): boolean {
    if (!this.canMove) return false;
    const p = this.state.board[idx];
    return !!p && p.color === this.state.playerColor;
  }

  /** Tujuan sah dari kotak `from` (promosi dikumpulkan jadi satu langkah ke-"q"; pilihan bidak lewat dialog). */
  legalTargets(fromIdx: number, squareOf: (i: number) => string): Array<{ to: string; promotion?: string; capture: boolean }> {
    const from = squareOf(fromIdx);
    const seen = new Set<string>();
    const out: Array<{ to: string; promotion?: string; capture: boolean }> = [];
    for (const m of this.game.moves({ square: from, verbose: true })) {
      if (seen.has(m.to)) continue;
      seen.add(m.to);
      out.push({ to: m.to, promotion: m.promotion ? "q" : undefined, capture: !!m.captured });
    }
    return out;
  }

  // ---- siklus permainan ----

  private resetSessionStats(): void {
    this.attempts = 0;
    this.wrongMoves = [];
    this.uniqueErrors = new Set();
    this.usedThemeHint = false;
    this.usedPieceHint = false;
  }

  private clearTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private beginSession(settings: GameSettings, daily: boolean): void {
    this.token++;
    this.settings = settings;
    this.deps.sound.init();
    this.usedPuzzles.clear();
    this._played = [];
    this.performance = [];
    this.startedAt = 0;
    this.resetSessionStats();
    this.ending = false;
    this.clearTimer();
    this.set({
      daily, gameOver: null, dailyResult: null, promotion: null, themeHintOpen: false, hintSquare: null, lastMove: null, anim: null,
      solved: 0, errors: 0, maxErrors: settings.maxErrors, timeLeft: settings.timeLimit, timeLimit: settings.timeLimit, timerClass: "",
      rating: settings.currentRating, showRating: settings.showRating, showThemeHint: settings.tipstemas, showPieceHint: settings.tipsPiece,
      skipVisible: false, progress: 0, active: true, screen: "game", feedback: { key: "findBestMove", type: "neutral" }
    });
    this.updateTimerView();
  }

  /** Mulai permainan dari isi formulir. Mengembalikan false bila puzzle pertama gagal dimuat (kembali ke pengaturan). */
  async startGame(form: SetupForm): Promise<boolean> {
    this.form = form;
    const settings = resolveSettings(form, this.deps.random);
    this.beginSession(settings, false);
    const token = this.token;
    if (settings.timeLimit > 0) this.timer = setInterval(() => this.tick(), 1000);
    const loaded = await this.loadNextPuzzle();
    if (token !== this.token) return false;
    if (!loaded && this.state.active) {
      this.clearTimer();
      this.set({ active: false, screen: "setup" });
    }
    return loaded;
  }

  async startDaily(form: SetupForm): Promise<boolean> {
    this.form = form;
    let resp: PuzzleSessionResponse;
    try {
      resp = await this.deps.api.dailyPuzzle();
    } catch (e) {
      console.warn("Gagal memuat puzzle harian dari server:", e);
      this.showAlert("errorLoadingpuzzle");
      return false;
    }
    this.beginSession(dailySettings(form, resp.rating), true);
    this.sessionId = resp.sessionId;
    this.startedAt = this.now();
    return this.applyPuzzle(resp);
  }

  /** "Main lagi": ulangi mode yang sama dengan pengaturan formulir terakhir. */
  async playAgain(form?: SetupForm): Promise<boolean> {
    const f = form || this.form;
    if (!f) return false;
    return this.state.daily ? this.startDaily(f) : this.startGame(f);
  }

  backToSettings(): void {
    this.token++;
    this.clearTimer();
    this.set({ screen: "setup", gameOver: null, dailyResult: null, active: false, daily: false, promotion: null, themeHintOpen: false, anim: null });
  }

  private tick(): void {
    if (!this.state.active) return;
    const timeLeft = this.state.timeLeft - 1;
    this.set({ timeLeft });
    this.updateTimerView();
    if (timeLeft <= 0) {
      this.deps.sound.playTimeUp();
      this.endGame();
    }
  }

  private updateTimerView(): void {
    const left = this.state.timeLeft;
    if (this.settings.timeLimit === 0) {
      this.set({ timerClass: "" });
      return;
    }
    this.set({ timerClass: left <= TIMER_CRITICAL ? "countdown-critical" : left <= TIMER_WARNING ? "countdown-warning" : "" });
  }

  private applyPuzzle(resp: PuzzleSessionResponse): boolean {
    this.sessionId = resp.sessionId;
    this.usedPuzzles.add(resp.puzzleId);
    this.totalMoves = resp.totalMoves;
    this.moveIndex = 1;
    try {
      this.game = new this.deps.Chess(resp.fen);
    } catch {
      this.showAlert("invalidPosition");
      return false;
    }
    const info: PuzzleInfo = { id: resp.puzzleId, fen: resp.fen, moves: [], rating: resp.rating, themes: resp.themes, playerColor: resp.playerColor, totalMoves: resp.totalMoves };
    this.startedAt = this.now();
    this.resetSessionStats();
    this.set({
      current: info, playerColor: resp.playerColor, rating: resp.rating, hintSquare: null, lastMove: null, skipVisible: false, promotion: null,
      feedback: { key: "findBestMove", type: "neutral" }
    });
    this.syncBoard();
    this.updateProgress();
    return true;
  }

  private async loadNextPuzzle(skipRetries = 0): Promise<boolean> {
    const token = this.token;
    if (skipRetries > MAX_LOAD_RETRIES) {
      console.error("Too many invalid puzzle, stopping");
      this.showAlert("errorLoadingpuzzle");
      this.endGame();
      return false;
    }
    this.set({ skipVisible: false, hintSquare: null });
    const s = this.settings;
    const colorPref = s.colorChoice === "random" ? s.randomColor : s.colorChoice;
    let resp: PuzzleSessionResponse;
    try {
      resp = await this.deps.api.nextPuzzle({
        themeFilter: s.themeFilter || [],
        themeMatchAll: s.themeMatchAll || false,
        colorChoice: colorPref === "white" || colorPref === "black" ? colorPref : "mixed",
        pieceCountMin: s.pieceCountMin,
        pieceCountMax: s.pieceCountMax,
        currentRating: s.currentRating,
        ratingIncrease: s.ratingIncrease
      });
    } catch (e) {
      if (token !== this.token) return false;
      const msg = e && (e as Error).message;
      if (msg === "no-match-for-filter") {
        this.showAlert("nopuzzleForFilter");
        return false;
      }
      if (msg === "all-played") {
        this.set({ active: false });
        this.showAlert("allpuzzlePlayed");
        this.after(ANIMATION.END_GAME_DELAY, () => this.endGame());
        return false;
      }
      console.warn("Gagal memuat puzzle dari server:", e);
      this.showAlert("errorLoadingpuzzle");
      return false;
    }
    if (token !== this.token) return false;
    this.sessionId = resp.sessionId;
    try {
      new this.deps.Chess(resp.fen);
    } catch {
      console.warn("Server mengembalikan FEN tidak valid:", resp.fen);
      return this.loadNextPuzzle(skipRetries + 1);
    }
    return this.applyPuzzle(resp);
  }

  private updateProgress(): void {
    const playerMoves = Math.ceil((this.totalMoves - 1) / 2);
    const done = Math.ceil((this.moveIndex - 1) / 2);
    this.set({ progress: playerMoves > 0 ? (done / playerMoves) * 100 : 0 });
  }

  // ---- langkah pemain ----

  /**
   * Coba langkah dari papan (klik/seret). Mengembalikan "promotion" bila perlu memilih bidak promosi,
   * true bila langkah dimainkan, false bila tak sah.
   */
  tryMove(from: string, to: string, promotion?: string): "promotion" | boolean {
    if (!this.canMove) return false;
    const piece = this.game.get(from);
    if (piece && piece.type === "p" && !promotion && isPromotionTarget(piece, to)) {
      const legal = this.game.moves({ square: from, verbose: true }).some((m) => m.to === to && m.flags.includes("p"));
      if (legal) {
        this.set({ promotion: { from, to, color: piece.color } });
        return "promotion";
      }
    }
    const captured = this.game.get(to);
    const move = this.game.move({ from, to, promotion });
    if (!move) return false;
    this.lastSoundTime = this.deps.sound.playMove({ ...soundInfoFromMove(move), captured: captured ? captured.type : null });
    this.set({ lastMove: { from, to }, promotion: null });
    this.syncBoard();
    void this.checkPlayerMove(move);
    return true;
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

  /** Langkah dari kolom ketik. Mengembalikan false (dan menampilkan pesan salah) bila tak valid. */
  submitMoveText(text: string): boolean {
    const typed = text.trim();
    if (!typed || !this.canMove) return false;
    const move = parseMoveInput(this.game, typed);
    if (!move) {
      this.setFeedback("invalidMoveWith", "wrong", typed);
      return false;
    }
    this.lastSoundTime = this.deps.sound.playMove(soundInfoFromMove(move));
    this.set({ lastMove: { from: move.from, to: move.to } });
    this.syncBoard();
    void this.checkPlayerMove(move);
    return true;
  }

  private async checkPlayerMove(move: JsMove): Promise<void> {
    const token = this.token;
    if (this.serverBusy || !this.sessionId) {
      this.game.undo();
      this.syncBoard();
      return;
    }
    this.serverBusy = true;
    const playerUci = move.from + move.to + (move.promotion || "");
    this.clearHint();

    let resp;
    try {
      resp = await this.deps.api.submitPuzzleMove(this.sessionId, move.from, move.to, move.promotion || null);
    } catch (e) {
      this.serverBusy = false;
      console.warn("Gagal menghubungi server untuk validasi langkah:", e);
      if (token === this.token) {
        this.game.undo();
        this.syncBoard();
      }
      return;
    }
    this.serverBusy = false;
    if (token !== this.token) return;

    if (!resp.correct) {
      this.game.undo();
      this.set({ lastMove: null });
      this.wrongMove(playerUci);
      this.syncBoard();
      return;
    }

    this.moveIndex = resp.moveIndex;
    this.updateProgress();
    if (this.settings.bonusTime > 0 && this.settings.timeLimit > 0) {
      this.set({ timeLeft: this.state.timeLeft + this.settings.bonusTime });
      this.updateTimerView();
    }

    if (resp.solved) {
      try {
        this.game.load(resp.fen);
      } catch {
        /* FEN tak terbaca: pertahankan posisi */
      }
      this.syncBoard();
      void this.puzzleSolved();
    } else if (this.state.active) {
      await this.makeOpponentMove(resp.fen, token);
    }
  }

  private diffForAnimation(beforeFen: string, afterFen: string): { from: string; to: string } | null {
    try {
      const before = new this.deps.Chess(beforeFen);
      const after = new this.deps.Chess(afterFen);
      let from: string | null = null;
      let to: string | null = null;
      let changed = 0;
      for (const f of "abcdefgh") {
        for (const r of "12345678") {
          const sq = f + r;
          const b = before.get(sq);
          const a = after.get(sq);
          const same = (!b && !a) || (!!b && !!a && b.type === a.type && b.color === a.color);
          if (!same) {
            changed++;
            if (b && !a) from = sq;
            if (a) to = sq;
          }
        }
      }
      if (changed !== 2 || !from || !to) return null;
      return { from, to };
    } catch {
      return null;
    }
  }

  private async makeOpponentMove(serverFen: string, token: number): Promise<void> {
    try {
      new this.deps.Chess(serverFen);
    } catch {
      console.warn("FEN lawan dari server tidak valid:", serverFen);
      this.syncBoard();
      return;
    }
    const finish = (): void => {
      this.game.load(serverFen);
      this.moveIndex++;
      this.syncBoard();
      this.setFeedback("yourMove", "neutral");
      this.updateProgress();
    };
    const diff = this.diffForAnimation(this.game.fen(), serverFen);
    const piece = diff ? this.game.get(diff.from) : null;
    if (!diff || !piece) {
      finish();
      return;
    }
    const anim: PieceAnim = { id: ++this.animId, from: diff.from, to: diff.to, pieceKey: pieceKey(piece), duration: this.settings.animationDuration };
    this.set({ anim });
    await this.sleep(anim.duration + 10);
    if (token !== this.token) return;
    this.set({ anim: null });
    finish();
  }

  private recordPerformance(rating: number, solved: boolean, timeSpent: number): void {
    this.performance.push({
      puzzleRating: rating, solved, timeSpent, attempts: this.attempts, usedThemeHint: this.usedThemeHint, usedPieceHint: this.usedPieceHint
    });
  }

  private pushPlayed(solved: boolean, attempts: number, timeSpent: number): void {
    if (!this.state.current) return;
    this._played.push({ puzzle: this.state.current, solved, attempts, timeSpent, wrongMoves: [...this.wrongMoves] });
  }

  private async puzzleSolved(): Promise<void> {
    const timeSpent = (this.now() - this.startedAt) / 1000;
    this.pushPlayed(true, this.attempts + 1, timeSpent);
    const cur = this.state.current;
    this.recordPerformance(cur ? cur.rating : 0, true, timeSpent);
    this.startedAt = 0;
    this.set({ solved: this.state.solved + 1 });
    this.flash("solvedPulse", ANIMATION.PULSE_DURATION);
    this.setFeedback("solvedMsg", "correct");
    this.deps.sound.playSolved(this.lastSoundTime);

    if (this.state.daily) {
      this.set({ active: false });
      this.after(ANIMATION.DAILY_RESULT_DELAY, () => this.showDailyResult(true));
      return;
    }
    this.settings = { ...this.settings, currentRating: this.settings.currentRating + this.settings.ratingIncrease };
    if (this.state.active) await this.loadNextPuzzle();
  }

  private wrongMove(playerUci: string): void {
    this.attempts++;
    this.wrongMoves.push({ expected: "", moveIndex: this.moveIndex });
    if (!this.uniqueErrors.has(playerUci)) {
      this.uniqueErrors.add(playerUci);
      const errors = this.state.errors + 1;
      this.set({ errors });
      if (this.settings.maxErrors > 0 && errors >= this.settings.maxErrors) {
        this.deps.sound.playWrong(this.lastSoundTime);
        this.endGame();
        return;
      }
    }
    this.deps.sound.playWrong(this.lastSoundTime);
    this.setFeedback("wrongMsg", "wrong");
    this.flash("boardShaking", ANIMATION.SHAKE_DURATION);
    if (this.settings.errorBehavior === "next" && !this.state.daily) {
      this.after(ANIMATION.SHAKE_DURATION + 300, () => {
        if (this.state.active) this.skipPuzzle();
      });
    } else {
      this.setFeedback("wrongTryAgainMsg", "wrong");
      this.set({ skipVisible: true });
    }
  }

  skipPuzzle(): void {
    if (!this.state.current) return;
    const timeSpent = (this.now() - this.startedAt) / 1000;
    this.pushPlayed(false, this.attempts, timeSpent);
    this.recordPerformance(this.state.current.rating, false, timeSpent);
    this.startedAt = 0;
    this.set({ skipVisible: false });
    if (this.state.daily) {
      this.set({ active: false });
      this.showDailyResult(false);
      return;
    }
    void this.loadNextPuzzle();
  }

  endGame(): void {
    if (this.ending) return;
    this.ending = true;
    this.token++;
    this.clearTimer();
    this.set({ active: false, promotion: null, anim: null });
    if (this.state.current && this.startedAt > 0) {
      const timeSpent = (this.now() - this.startedAt) / 1000;
      this.pushPlayed(false, this.attempts, timeSpent);
      this.recordPerformance(this.state.current.rating, false, timeSpent);
      this.startedAt = 0;
    }
    const perf = calculatePerformanceRating(this.performance);
    const view: GameOverView = {
      score: this.state.solved,
      highestRating: Math.round(this.settings.currentRating),
      performance: perf !== null && this.performance.length >= 3 ? perf : null,
      highscore: null
    };
    if (!this.state.daily) {
      const result = saveAndCompareHighscore(this.settings, this.state.solved, this.state.errors, this.deps.storage === undefined ? undefined : this.deps.storage, this.deps.now ? () => new Date(this.deps.now!()) : undefined);
      view.highscore = { ...result, current: { solved: this.state.solved, maxRating: Math.round(this.settings.currentRating) } };
    }
    this.set({ gameOver: view });
  }

  private showDailyResult(solved: boolean): void {
    const first = this._played[0];
    const cur = this.state.current;
    this.set({
      screen: "daily",
      dailyResult: {
        solved,
        rating: cur ? cur.rating : 0,
        themes: cur ? cur.themes : "",
        timeSpent: first ? first.timeSpent : 0,
        attempts: first ? first.attempts : 0
      }
    });
  }

  showReview(): void {
    this.set({ screen: "review", gameOver: null });
  }

  // ---- petunjuk ----

  openThemeHint(): void {
    if (!this.state.active || !this.state.current) return;
    this.usedThemeHint = true;
    this.set({ themeHintOpen: true });
  }

  closeThemeHint(): void {
    this.set({ themeHintOpen: false });
  }

  async showPieceHint(): Promise<void> {
    if (!this.state.active || !this.state.current || !this.sessionId || this.moveIndex >= this.totalMoves) return;
    this.usedPieceHint = true;
    const token = this.token;
    try {
      const resp = await this.deps.api.puzzleHint(this.sessionId);
      if (token !== this.token) return;
      this.set({ hintSquare: resp.fromSquare });
    } catch (e) {
      console.warn("Gagal mengambil hint dari server:", e);
    }
  }

  private clearHint(): void {
    if (this.state.hintSquare) this.set({ hintSquare: null });
  }
}
