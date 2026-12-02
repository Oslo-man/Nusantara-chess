import type { ChessGameLike, ChessGameStatic, ChessMove } from "../runtime";
import { squareIndex, squareName } from "../chess/uci";

/**
 * Inti permainan melawan bot di /play (tanpa React/DOM) — pengganti state `state.*` di features/play.
 * Server membuat pertandingan (`findMatch`), memvalidasi langkah (`submitMove`) dan menentukan hasil;
 * lawan dihitung di browser oleh Stockfish (`getBestMove`). Jam berjalan lokal dan disinkronkan dari server.
 */

export type Side = "w" | "b";
export type Result = "win" | "draw" | "loss";

export interface BotInfo {
  name: string;
  elo: number;
  flag?: string;
  title?: string;
  avatarImage?: string;
}

export interface TimeControl {
  time: number;
  inc: number;
  category: "bullet" | "blitz" | "rapid" | string;
  custom?: boolean;
}

export interface ServerMatch {
  id: number | string;
  fen: string;
  playerColor: Side;
  playerMs: number;
  botMs: number;
  bot: BotInfo;
  status?: string;
  createdAt?: number;
  category?: string;
}

export interface Outcome {
  result: Result;
  reason?: string;
  eloBefore?: number;
  eloAfter?: number;
  eloChange?: number | null;
  opponentEloChange?: number;
  guest?: boolean;
  user?: Record<string, unknown> & { isGuest?: boolean };
  savedGameId?: string | null;
}

export interface MoveResponse {
  gameOver?: boolean;
  outcome?: Outcome | null;
  match: ServerMatch;
}

export interface PlayApi {
  submitMove(matchId: number | string, from: string, to: string, promotion: string | null): Promise<MoveResponse>;
  getMatchState(matchId: number | string): Promise<{ match: ServerMatch }>;
  claimTimeout(matchId: number | string): Promise<MoveResponse>;
  resign(matchId: number | string): Promise<MoveResponse>;
  abortMatch(matchId: number | string): Promise<unknown>;
}

export interface PlayEngine {
  init(): Promise<void>;
  newGame(): void;
  setElo(elo: number): void;
  getBestMove(fen: string, ms: number): Promise<string>;
}

export interface Scheduler {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

export const realScheduler: Scheduler = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (h) => clearInterval(h as ReturnType<typeof setInterval>)
};

export type MoveSound = "move" | "capture" | "check" | "castle" | "promote";

export interface PlayState {
  status: "idle" | "playing" | "over";
  matchId: number | string | null;
  bot: BotInfo | null;
  playerColor: Side;
  timeControl: TimeControl | null;
  /** positions[i] = posisi setelah i langkah; terakhir = live */
  positions: ChessGameLike[];
  sans: string[];
  /** lastMoves[i] = langkah yang menghasilkan positions[i+1] */
  lastMoves: Array<{ from: number; to: number }>;
  viewIndex: number;
  playerMs: number;
  botMs: number;
  serverBusy: boolean;
  premove: { from: number; to: number | null; piece: string } | null;
  outcome: Outcome | null;
  lastResult: Result | null;
  gameStartTime: number | null;
  /** galat untuk ditampilkan UI (sekali) */
  notice: string | null;
  engineError: string | null;
}

export interface PlayDeps {
  api: PlayApi;
  createEngine: () => PlayEngine;
  ChessGame: ChessGameStatic;
  scheduler?: Scheduler;
  onMove?: (sound: MoveSound) => void;
  /** dipanggil sekali saat permainan berakhir dengan hasil dari server (UI menyimpan ke penyimpanan lokal) */
  onGameOver?: (outcome: Outcome, snapshot: PlayState) => void;
}

export interface ResumeData {
  sanHistory?: string[];
  plySnapshots?: string[];
  lastMoveSquaresPerPly?: Array<{ from: string; to: string }>;
}

const BOT_REPLY_DELAY_MS = 300;
const CLOCK_TICK_MS = 250;

export function botThinkTime(category: string, botMs: number): number {
  if (category === "bullet") return Math.min(1200, Math.max(300, botMs * 0.03));
  if (category === "blitz") return Math.min(2500, Math.max(500, botMs * 0.05));
  return Math.min(4000, Math.max(800, botMs * 0.06));
}

export function formatMs(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}

const errOf = (e: unknown): string => String((e && (e as { message?: string }).message) || e);
type ApiError = { status?: number; payload?: { match?: ServerMatch } | null; message?: string };

export class PlayGameController {
  private state: PlayState = this.blank();
  private listeners = new Set<() => void>();
  private engine: PlayEngine | null = null;
  private engineReady = false;
  private deferred: { from: string; to: string; promo: string | null; session: number } | null = null;
  private session = 0;
  private clockHandle: unknown = null;
  private lastTick = 0;
  private sched: Scheduler;
  private pendingTimers = new Set<unknown>();

  constructor(private deps: PlayDeps) {
    this.sched = deps.scheduler || realScheduler;
  }

  // ---------- store ----------
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  };
  getState = () => this.state;
  private set(patch: Partial<PlayState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  private blank(): PlayState {
    return {
      status: "idle", matchId: null, bot: null, playerColor: "w", timeControl: null, positions: [], sans: [], lastMoves: [],
      viewIndex: 0, playerMs: 0, botMs: 0, serverBusy: false, premove: null, outcome: null, lastResult: null,
      gameStartTime: null, notice: null, engineError: null
    };
  }

  // ---------- util ----------
  private get live(): ChessGameLike {
    return this.state.positions[this.state.positions.length - 1];
  }

  get active(): boolean {
    return this.state.status === "playing";
  }
  get isPlayersTurn(): boolean {
    return this.active && !!this.live && this.live.turn === this.state.playerColor;
  }
  get atLive(): boolean {
    return this.state.viewIndex === this.state.positions.length - 1;
  }
  /** Papan menerima langkah biasa: giliran pemain, posisi live, dan server tidak sibuk. */
  get canMove(): boolean {
    return this.isPlayersTurn && this.atLive && !this.state.serverBusy;
  }
  /** Papan menerima input premove: giliran lawan dan posisi live. */
  get canPremove(): boolean {
    return this.active && !!this.live && this.live.turn !== this.state.playerColor && this.atLive;
  }

  private later(fn: () => void, ms: number) {
    const h = this.sched.setTimeout(() => {
      this.pendingTimers.delete(h);
      fn();
    }, ms);
    this.pendingTimers.add(h);
  }

  // ---------- memulai ----------
  async start(match: ServerMatch, timeControl: TimeControl, resume?: ResumeData): Promise<boolean> {
    this.session++;
    const session = this.session;
    this.stopClock();
    this.deferred = null;
    const game = this.deps.ChessGame.fromFEN(match.fen);
    const synced = !!(resume && resume.plySnapshots && resume.plySnapshots.length && resume.sanHistory && resume.plySnapshots.length === resume.sanHistory.length + 1);
    let positions: ChessGameLike[] = [game];
    let lastMoves: Array<{ from: number; to: number }> = [];
    let sans: string[] = [];
    if (synced && resume) {
      try {
        positions = resume.plySnapshots!.map((fen) => this.deps.ChessGame.fromFEN(fen));
        sans = resume.sanHistory!.slice();
        const sq = resume.lastMoveSquaresPerPly;
        lastMoves = sq && sq.length === sans.length ? sq.map((s) => ({ from: squareIndex(s.from), to: squareIndex(s.to) })) : [];
      } catch {
        positions = [game];
        sans = [];
        lastMoves = [];
      }
    }
    if (positions.length > 1 && positions[positions.length - 1].toFEN().split(" ").slice(0, 2).join(" ") !== game.toFEN().split(" ").slice(0, 2).join(" ")) {
      positions = [game];
      sans = [];
      lastMoves = [];
    } else if (positions.length > 1) {
      positions[positions.length - 1] = game; // posisi live selalu dari server
    }
    this.state = {
      ...this.blank(), status: "playing", matchId: match.id, bot: match.bot, playerColor: match.playerColor, timeControl,
      positions, sans, lastMoves, viewIndex: positions.length - 1, playerMs: match.playerMs, botMs: match.botMs,
      gameStartTime: match.createdAt || this.sched.now()
    };
    this.listeners.forEach((l) => l());
    this.startClock();

    if (!this.engine) {
      const engine = this.deps.createEngine();
      try {
        await engine.init();
      } catch (e) {
        if (session !== this.session) return false;
        this.stopClock();
        this.set({ engineError: "Gagal memuat Stockfish lokal: " + errOf(e) });
        return false;
      }
      this.engine = engine;
      this.engineReady = true;
    }
    if (session !== this.session) return false;
    this.engine!.newGame();
    this.engine!.setElo(match.bot.elo);
    if (this.live.turn !== match.playerColor) this.later(() => this.requestBotMove(), BOT_REPLY_DELAY_MS);
    return true;
  }

  // ---------- langkah ----------
  legalMovesFrom(idx: number): ChessMove[] {
    if (!this.isPlayersTurn || !this.atLive) return [];
    return this.live.legalMovesFor(idx).filter((m) => !m.promotion || m.promotion === "q");
  }

  canPick(idx: number): boolean {
    const p = this.live ? this.live.pieceAt(idx) : null;
    return !!p && p.color === this.state.playerColor && (this.canMove || this.canPremove);
  }

  /** Langkah pemain; `allowWhilePending` dipakai premove (boleh saat server sibuk -> ditunda). */
  playerMove(move: { from: number; to: number; promotion?: string }, allowWhilePending = false): boolean {
    if (!this.isPlayersTurn || !this.atLive) return false;
    if (this.state.serverBusy && !allowWhilePending) return false;
    const cands = this.live.legalMovesFor(move.from).filter((m) => m.to === move.to);
    const legal = move.promotion ? cands.find((m) => m.promotion === move.promotion) : cands.find((m) => !m.promotion) || cands.find((m) => m.promotion === "q");
    if (!legal) return false;
    this.apply(legal, "player");
    const from = squareName(legal.from);
    const to = squareName(legal.to);
    const promo = legal.promotion || null;
    if (this.state.serverBusy) this.deferred = { from, to, promo, session: this.session };
    else this.submit(from, to, promo, "player");
    return true;
  }

  private apply(move: ChessMove, by: "player" | "bot") {
    const before = this.live;
    const after = before.clone();
    after.applyMove(move);
    if (this.deps.onMove) {
      const sound: MoveSound = move.castle ? "castle" : move.promotion ? "promote" : after.inCheck(after.turn) ? "check" : before.pieceAt(move.to) || move.enPassant ? "capture" : "move";
      this.deps.onMove(sound);
    }
    const san = before.moveToSANFull(move, after);
    const s = this.state;
    const positions = [...s.positions, after];
    // increment untuk yang baru melangkah
    const incMs = ((s.timeControl && s.timeControl.inc) || 0) * 1000;
    this.set({
      positions, sans: [...s.sans, san], lastMoves: [...s.lastMoves, { from: move.from, to: move.to }], viewIndex: positions.length - 1,
      playerMs: by === "player" ? s.playerMs + incMs : s.playerMs,
      botMs: by === "bot" ? s.botMs + incMs : s.botMs
    });
  }

  private async submit(from: string, to: string, promo: string | null, mover: "player" | "bot") {
    const session = this.session;
    this.set({ serverBusy: true });
    try {
      const res = await this.deps.api.submitMove(this.state.matchId!, from, to, promo);
      if (session !== this.session) return;
      if (res.gameOver) {
        this.deferred = null;
        this.applyOutcome(res);
        return;
      }
      this.set({ playerMs: res.match.playerMs, botMs: res.match.botMs });
      if (mover === "player") this.later(() => this.requestBotMove(), BOT_REPLY_DELAY_MS);
      else this.firePremove();
    } catch (err) {
      this.deferred = null;
      if (session !== this.session) return;
      const e = err as ApiError;
      if (e.status === 422 && e.payload && e.payload.match) {
        this.resync(e.payload.match);
        this.set({ notice: "Langkah tidak sinkron dengan server, papan disegarkan ke posisi resmi." });
      } else if (e.status === 409 && e.payload && e.payload.match) {
        this.resync(e.payload.match);
      } else {
        this.set({ notice: e.message || "Gagal mengirim langkah ke server." });
      }
    } finally {
      if (session === this.session) {
        this.set({ serverBusy: false });
        const d = this.deferred;
        if (d) {
          this.deferred = null;
          if (this.active && d.session === this.session) this.submit(d.from, d.to, d.promo, "player");
        }
      }
    }
  }

  private resync(match: ServerMatch) {
    this.state = { ...this.state }; // tidak mengubah riwayat; posisi live diganti
    const positions = this.state.positions.slice();
    positions[positions.length - 1] = this.deps.ChessGame.fromFEN(match.fen);
    this.set({ positions, playerMs: match.playerMs, botMs: match.botMs, premove: null });
  }

  private applyOutcome(res: MoveResponse) {
    const positions = this.state.positions.slice();
    positions[positions.length - 1] = this.deps.ChessGame.fromFEN(res.match.fen);
    this.set({ positions });
    this.end(res.outcome || null);
  }

  private end(outcome: Outcome | null) {
    this.stopClock();
    this.set({ status: "over", premove: null, outcome, lastResult: outcome ? outcome.result : this.state.lastResult });
    if (outcome && this.deps.onGameOver) this.deps.onGameOver(outcome, this.state);
  }

  private async requestBotMove() {
    if (!this.engineReady || !this.active || !this.engine) return;
    const session = this.session;
    const s = this.state;
    const fen = this.live.toFEN();
    const uci = await this.engine.getBestMove(fen, botThinkTime(s.timeControl!.category, s.botMs));
    if (!this.active || session !== this.session) return;
    if (!uci || uci === "(none)") {
      try {
        const st = await this.deps.api.getMatchState(this.state.matchId!);
        if (session === this.session && st.match.status !== "active") this.applyOutcome({ match: st.match, outcome: null });
      } catch {
        /* diabaikan */
      }
      return;
    }
    const from = squareIndex(uci.slice(0, 2));
    const to = squareIndex(uci.slice(2, 4));
    const promo = uci.length > 4 ? uci[4] : null;
    const legals = this.live.legalMovesFor(from);
    const move = legals.find((m) => m.to === to && (!promo || m.promotion === promo)) || legals.find((m) => m.to === to);
    if (!move) {
      this.set({ engineError: "Bot mengirim langkah tidak valid: " + uci });
      return;
    }
    this.apply(move, "bot");
    this.submit(squareName(move.from), squareName(move.to), move.promotion || null, "bot");
    this.firePremove();
  }

  // ---------- premove ----------
  /** Target premove: langkah pseudo-legal + kotak bidak sendiri (non-raja) yang terjangkau andai bidak itu lawan. */
  premoveTargets(idx: number): number[] {
    const game = this.live;
    const piece = game ? game.pieceAt(idx) : null;
    if (!piece) return [];
    const seen = new Set<number>();
    const out: number[] = [];
    const add = (t: number) => {
      if (!seen.has(t)) {
        seen.add(t);
        out.push(t);
      }
    };
    game.pseudoMovesFor(idx).forEach((m) => add(m.to));
    const enemy: Side = piece.color === "w" ? "b" : "w";
    const ghost = game.clone();
    for (let i = 0; i < 64; i++) {
      const p = ghost.board[i];
      if (i !== idx && p && p.color === piece.color) ghost.board[i] = { type: p.type, color: enemy };
    }
    ghost.pseudoMovesFor(idx).forEach((m) => {
      const occ = game.pieceAt(m.to);
      if (occ && occ.color === piece.color && occ.type !== "k") add(m.to);
    });
    return out;
  }

  setPremove(p: { from: number; to: number | null; piece: string } | null) {
    this.set({ premove: p });
  }

  private firePremove() {
    const p = this.state.premove;
    if (!p || p.to === null) {
      if (p) this.set({ premove: null });
      return;
    }
    this.set({ premove: null });
    if (this.live.turn !== this.state.playerColor) return;
    const cur = this.live.pieceAt(p.from);
    if (!cur || cur.color !== this.state.playerColor || (p.piece && cur.type !== p.piece)) return;
    const move = this.live.legalMovesFor(p.from).find((m) => m.to === p.to);
    if (!move) return;
    this.playerMove({ from: move.from, to: move.to, promotion: move.promotion }, true);
  }

  // ---------- jam ----------
  private startClock() {
    this.stopClock();
    this.lastTick = this.sched.now();
    this.clockHandle = this.sched.setInterval(() => this.tick(), CLOCK_TICK_MS);
  }

  private stopClock() {
    if (this.clockHandle !== null) this.sched.clearInterval(this.clockHandle);
    this.clockHandle = null;
  }

  private tick() {
    const now = this.sched.now();
    const elapsed = now - this.lastTick;
    this.lastTick = now;
    if (!this.active || this.state.serverBusy) return;
    const s = this.state;
    if (this.live.turn === s.playerColor) {
      const ms = s.playerMs - elapsed;
      this.set({ playerMs: Math.max(0, ms) });
      if (ms <= 0) this.claimTimeout();
    } else {
      const ms = s.botMs - elapsed;
      this.set({ botMs: Math.max(0, ms) });
      if (ms <= 0) this.claimTimeout();
    }
  }

  private async claimTimeout() {
    if (this.state.serverBusy) return;
    const session = this.session;
    this.set({ serverBusy: true });
    this.stopClock();
    try {
      const res = await this.deps.api.claimTimeout(this.state.matchId!);
      if (session !== this.session) return;
      if (res.gameOver) this.applyOutcome(res);
      else {
        this.resync(res.match);
        this.startClock();
      }
    } catch (err) {
      if (session !== this.session) return;
      const e = err as ApiError;
      if (e.payload && e.payload.match) this.resync(e.payload.match);
      if (this.active) this.startClock();
    } finally {
      if (session === this.session) this.set({ serverBusy: false });
    }
  }

  // ---------- akhir ----------
  async resign(): Promise<void> {
    if (!this.active || this.state.serverBusy) return;
    const session = this.session;
    this.set({ serverBusy: true });
    this.stopClock();
    try {
      const res = await this.deps.api.resign(this.state.matchId!);
      if (session === this.session) this.applyOutcome(res);
    } catch (err) {
      if (session !== this.session) return;
      this.set({ notice: errOf(err) || "Gagal mengirim menyerah ke server." });
      this.startClock();
    } finally {
      if (session === this.session) this.set({ serverBusy: false });
    }
  }

  /** Batalkan pertandingan sebelum ada langkah (tanpa perubahan rating). false bila tidak boleh / gagal. */
  async abort(): Promise<boolean> {
    if (!this.active || this.state.sans.length > 0) return false;
    try {
      await this.deps.api.abortMatch(this.state.matchId!);
    } catch (err) {
      this.set({ notice: errOf(err) || "Gagal membatalkan pertandingan di server." });
      return false;
    }
    this.session++;
    this.stopClock();
    this.set({ status: "over", premove: null });
    return true;
  }

  // ---------- riwayat ----------
  view(index: number) {
    const n = this.state.positions.length;
    if (!n) return;
    this.set({ viewIndex: Math.max(0, Math.min(n - 1, index)) });
  }

  clearNotice() {
    if (this.state.notice || this.state.engineError) this.set({ notice: null, engineError: null });
  }

  /** PGN (header dasar + langkah); hasil dari permainan terakhir. */
  buildPgn(username: string | null, date: Date = new Date()): string {
    const s = this.state;
    const me = username || "Pemain";
    const bot = s.bot ? s.bot.name : "Bot";
    const white = s.playerColor === "w";
    let tag = "*";
    if (s.lastResult === "win") tag = white ? "1-0" : "0-1";
    else if (s.lastResult === "loss") tag = white ? "0-1" : "1-0";
    else if (s.lastResult === "draw") tag = "1/2-1/2";
    let text = "";
    s.sans.forEach((san, i) => {
      text += (i % 2 === 0 ? Math.floor(i / 2) + 1 + ". " : "") + san + " ";
    });
    return (
      '[Event "NusantaraChess"]\n[Site "NusantaraChess"]\n[Date "' + date.toISOString().slice(0, 10).replace(/-/g, ".") + '"]\n' +
      '[White "' + (white ? me : bot) + '"]\n[Black "' + (white ? bot : me) + '"]\n[Result "' + tag + '"]\n\n' + text.trim() + " " + tag
    );
  }

  dispose() {
    this.session++;
    this.stopClock();
    this.pendingTimers.forEach((h) => this.sched.clearTimeout(h));
    this.pendingTimers.clear();
    this.listeners.clear();
    this.engine = null;
  }
}

