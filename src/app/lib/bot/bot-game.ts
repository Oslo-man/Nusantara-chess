import { findMoveByUci, moveToUci } from "../chess/uci";
import { normalizeCharacter, engineFileFor } from "./engine-files";
import type { ChessGameLike, ChessGameStatic, ChessMove } from "../runtime";

/**
 * Inti permainan melawan bot (tanpa React/DOM) — pengganti state global `g_*` di features/bot.
 * Protokol server (sesi latihan): langkah pemain dikirim optimistis (`mover: "player"`), langkah mesin dihitung
 * klien lalu dilaporkan (`mover: "bot"`); server menentukan akhir permainan (`gameOver`, `match.result`).
 */

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export type Side = "w" | "b";
export type GameResult = "win" | "draw" | "loss";
export type BotGameStatus = "idle" | "starting" | "playing" | "over";

export interface PracticeMatch {
  id: number | string;
  character: string;
  playerColor: Side;
  mode: string;
  status: string;
  uciHistory?: string[];
  sanHistory?: string[];
  startFen?: string | null;
  fen: string;
  result?: GameResult;
}

export interface PracticeApi {
  startPractice(character: string, color: Side, startFen?: string | null, options?: { mode: string; level?: number }): Promise<{ match: { id: number | string } }>;
  submitPracticeMove(id: number | string, from: string, to: string, promotion: string | null, mover: "player" | "bot"): Promise<{ gameOver?: boolean; match: { result?: GameResult } }>;
  getPracticeState(id: number | string): Promise<{ match: PracticeMatch }>;
  resignPractice(id: number | string): Promise<unknown>;
}

export interface EngineLike {
  newGame(): void;
  setPosition(fen: string): void;
  applyMove(uci: string): void;
  search(ms: number): Promise<string>;
  terminate(): void;
  /** info pencarian ("pv ...") dan pesan mesin; opsional agar mesin palsu di tes tetap sederhana */
  onInfo?(listener: (text: string) => void): () => void;
}

export interface PlayedMove {
  uci: string;
  san: string;
  from: number;
  to: number;
  by: "player" | "bot";
}

export type MoveSound = "move" | "capture" | "check" | "castle" | "promote";

export interface BotGameState {
  status: BotGameStatus;
  matchId: number | string | null;
  character: string;
  playerColor: Side;
  mode: string;
  /** positions[0] = awal, terakhir = posisi langsung (live) */
  positions: ChessGameLike[];
  moves: PlayedMove[];
  viewIndex: number;
  lastMove: { from: number; to: number } | null;
  serverBusy: boolean;
  thinking: boolean;
  result: GameResult | null;
  error: string | null;
  /** FEN awal bila permainan dimulai dari posisi kustom (untuk PGN) */
  startFen: string | null;
  /** langkah yang sudah dipasang pemain saat giliran lawan (dijalankan setelah mesin melangkah) */
  premove: { from: number; to: number } | null;
  /** teks info mesin terakhir ("pv ...") */
  info: string;
}

export interface BotGameDeps {
  api: PracticeApi;
  createEngine: (file: string) => EngineLike;
  ChessGame: ChessGameStatic;
  /** waktu pencarian mesin (ms) */
  searchMs?: () => number;
  /** dipanggil tiap langkah dimainkan (pemain/mesin) untuk efek suara */
  onMove?: (sound: MoveSound) => void;
}

export interface NewGameOptions {
  character: string;
  playerColor: Side;
  mode: string;
  level?: number;
  startFen?: string | null;
}

const errMsg = (e: unknown) => (e && (e as { message?: string }).message) || String(e);
const sameFen = (a: string, b: string) => a.split(" ").slice(0, 2).join(" ") === b.split(" ").slice(0, 2).join(" ");

export class BotGameController {
  private state: BotGameState;
  private listeners = new Set<() => void>();
  private engine: EngineLike | null = null;
  private deferred: ChessMove | null = null;
  private gen = 0;
  /** true setelah leave(): jangan memulai pencarian mesin / premove sampai newGame() atau resume() berikutnya. */
  private away = false;

  constructor(private deps: BotGameDeps) {
    this.state = this.blank("", "w", "challenge");
  }

  // ---------- store ----------
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  };
  getState = () => this.state;

  private set(patch: Partial<BotGameState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  private blank(character: string, playerColor: Side, mode: string): BotGameState {
    return {
      status: "idle",
      matchId: null,
      character,
      playerColor,
      mode,
      positions: [],
      moves: [],
      viewIndex: 0,
      lastMove: null,
      serverBusy: false,
      thinking: false,
      result: null,
      error: null,
      startFen: null,
      premove: null,
      info: ""
    };
  }

  // ---------- util ----------
  private get live(): ChessGameLike {
    const p = this.state.positions;
    return p[p.length - 1];
  }

  get isPlayersTurn(): boolean {
    return this.state.status === "playing" && !!this.live && this.live.turn === this.state.playerColor;
  }

  /** Papan menerima langkah pemain: sedang bermain, giliran pemain, dan sedang melihat posisi live. */
  get canMove(): boolean {
    const s = this.state;
    return this.isPlayersTurn && s.matchId !== null && s.viewIndex === s.positions.length - 1;
  }

  legalMovesFrom(idx: number): ChessMove[] {
    return this.canMove ? this.live.legalMovesFor(idx) : [];
  }

  canPick(idx: number): boolean {
    if (!this.canMove) return false;
    const p = this.live.board[idx];
    return !!p && p.color === this.state.playerColor;
  }

  private disposeEngine() {
    if (this.engine) this.engine.terminate();
    this.engine = null;
  }

  private ensureEngine(): EngineLike {
    if (!this.engine) {
      const engine = this.deps.createEngine(engineFileFor(this.state.character));
      if (engine.onInfo) engine.onInfo((text) => this.set({ info: text }));
      this.engine = engine;
    }
    return this.engine;
  }

  // ---------- siklus permainan ----------
  newGame(opts: NewGameOptions): boolean {
    this.gen++;
    this.away = false;
    const gen = this.gen;
    this.disposeEngine();
    this.deferred = null;
    const character = normalizeCharacter(opts.character);
    let game: ChessGameLike;
    try {
      game = this.deps.ChessGame.fromFEN(opts.startFen || START_FEN);
    } catch (e) {
      this.state = { ...this.blank(character, opts.playerColor, opts.mode), error: "FEN tidak valid." };
      this.listeners.forEach((l) => l());
      return false;
    }
    this.state = { ...this.blank(character, opts.playerColor, opts.mode), status: "starting", positions: [game], startFen: opts.startFen || null };
    this.listeners.forEach((l) => l());

    const engine = this.ensureEngine();
    engine.newGame();
    engine.setPosition(game.toFEN());

    this.deps.api
      .startPractice(character, opts.playerColor, opts.startFen || undefined, { mode: opts.mode, level: opts.level })
      .then((data) => {
        if (gen !== this.gen) return;
        this.set({ matchId: data.match.id, status: "playing" });
        if (opts.playerColor === "b") this.engineMove();
      })
      .catch((err) => {
        if (gen !== this.gen) return;
        this.set({ status: "idle", error: "Tidak bisa memulai sesi di server: " + errMsg(err) });
      });
    return true;
  }

  /**
   * Mulai dari posisi FEN kustom; pemain memegang sisi yang jalan. Mengembalikan pesan galat bila FEN tidak valid
   * (permainan berjalan TIDAK diubah), atau null bila berhasil.
   */
  changeFen(fen: string): string | null {
    const text = fen.trim();
    let game: ChessGameLike;
    try {
      game = this.deps.ChessGame.fromFEN(text);
    } catch (e) {
      return "FEN tidak valid: " + errMsg(e);
    }
    const s = this.state;
    this.newGame({ character: s.character, playerColor: game.turn, mode: s.mode, startFen: text });
    return null;
  }

  /**
   * Batalkan langkah terakhir (kembali ke giliran pemain) dan buka sesi server baru dari posisi itu.
   * Hanya bila server tidak sibuk.
   */
  undo(): boolean {
    const s = this.state;
    if (s.moves.length === 0 || s.serverBusy || s.status === "starting" || s.positions.length < 2) return false;
    let n = s.positions.length - 2;
    if (s.positions[n].turn !== s.playerColor && n > 0) n -= 1;
    const positions = s.positions.slice(0, n + 1);
    const moves = s.moves.slice(0, n);
    const last = moves[moves.length - 1];
    this.gen++;
    const gen = this.gen;
    this.disposeEngine();
    this.deferred = null;
    this.state = {
      ...s,
      positions,
      moves,
      viewIndex: n,
      lastMove: last ? { from: last.from, to: last.to } : null,
      status: "starting",
      matchId: null,
      result: null,
      serverBusy: false,
      thinking: false,
      error: null,
      premove: null,
      info: ""
    };
    this.listeners.forEach((l) => l());
    const live = positions[n];
    this.ensureEngine().setPosition(live.toFEN());
    this.deps.api
      .startPractice(s.character, s.playerColor, live.toFEN(), { mode: s.mode })
      .then((data) => {
        if (gen !== this.gen) return;
        this.set({ matchId: data.match.id, status: "playing" });
        if (live.turn !== s.playerColor) this.engineMove();
      })
      .catch((err) => {
        if (gen !== this.gen) return;
        this.set({ status: "idle", error: "Tidak bisa memulai sesi di server: " + errMsg(err) });
      });
    return true;
  }

  /** Lanjutkan sesi aktif dari server. false bila posisi tidak bisa dipulihkan. */
  resume(match: PracticeMatch): boolean {
    this.gen++;
    this.away = false;
    this.deferred = null;
    const character = normalizeCharacter(match.character);
    this.state = { ...this.blank(character, match.playerColor === "w" ? "w" : "b", match.mode === "challenge" ? "challenge" : "friendly"), matchId: match.id, status: "playing" };
    if (!this.rebuild(match)) {
      this.state = this.blank(character, this.state.playerColor, this.state.mode);
      this.listeners.forEach((l) => l());
      return false;
    }
    this.listeners.forEach((l) => l());
    if (!this.isPlayersTurn) this.engineMove();
    return true;
  }

  /** Bangun ulang posisi dari data sesi server (riwayat UCI bila konsisten, jika tidak dari FEN akhir). */
  private rebuild(m: PracticeMatch): boolean {
    this.disposeEngine();
    this.deferred = null;
    const G = this.deps.ChessGame;
    const ucis = m.uciHistory || [];
    const sans = m.sanHistory || [];
    let positions: ChessGameLike[] = [];
    let moves: PlayedMove[] = [];
    let replayed = false;

    if (ucis.length === sans.length) {
      try {
        let g = G.fromFEN(m.startFen || START_FEN);
        positions = [g];
        replayed = true;
        for (let i = 0; i < ucis.length; i++) {
          const mv = findMoveByUci(g, ucis[i]);
          if (!mv) {
            replayed = false;
            break;
          }
          const next = g.clone();
          next.applyMove(mv);
          moves.push({ uci: ucis[i], san: sans[i], from: mv.from, to: mv.to, by: g.turn === this.state.playerColor ? "player" : "bot" });
          positions.push(next);
          g = next;
        }
        if (replayed && !sameFen(g.toFEN(), m.fen)) replayed = false;
      } catch {
        replayed = false;
      }
    }
    if (!replayed) {
      try {
        positions = [G.fromFEN(m.fen)];
        moves = [];
      } catch {
        return false;
      }
    }
    const n = positions.length;
    const last = moves[moves.length - 1];
    this.state = {
      ...this.state,
      positions,
      moves,
      viewIndex: n - 1,
      lastMove: last ? { from: last.from, to: last.to } : null,
      serverBusy: false,
      thinking: false,
      result: null,
      error: null,
      premove: null,
      startFen: m.startFen || null,
      status: m.status === "active" ? "playing" : "over"
    };
    const engine = this.ensureEngine();
    engine.setPosition(positions[n - 1].toFEN());
    return true;
  }

  // ---------- langkah ----------
  private findLegal(from: number, to: number, promotion?: string): ChessMove | null {
    const cands = this.live.legalMovesFor(from).filter((m) => m.to === to);
    if (cands.length === 0) return null;
    if (promotion) return cands.find((m) => (m.promotion || "").toLowerCase() === promotion.toLowerCase()) || null;
    return cands.find((m) => !m.promotion) || cands.find((m) => m.promotion === "q") || null;
  }

  /** Langkah pemain. Tanpa `allowWhileBusy`, ditolak saat server masih memproses langkah sebelumnya. */
  playerMove(move: { from: number; to: number; promotion?: string }, opts: { allowWhileBusy?: boolean } = {}): boolean {
    if (!this.canMove) return false;
    if (this.state.serverBusy && !opts.allowWhileBusy) return false;
    const legal = this.findLegal(move.from, move.to, move.promotion);
    if (!legal) return false;
    this.push(legal, "player");
    if (this.state.serverBusy) this.deferred = legal;
    else this.submit(legal, "player");
    return true;
  }

  private push(move: ChessMove, by: "player" | "bot") {
    const before = this.live;
    const after = before.clone();
    after.applyMove(move);
    if (this.deps.onMove) {
      const sound: MoveSound = move.castle ? "castle" : move.promotion ? "promote" : after.inCheck(after.turn) ? "check" : before.board[move.to] || move.enPassant ? "capture" : "move";
      this.deps.onMove(sound);
    }
    const played: PlayedMove = { uci: moveToUci(move), san: before.moveToSANFull(move, after), from: move.from, to: move.to, by };
    const positions = [...this.state.positions, after];
    this.set({
      positions,
      moves: [...this.state.moves, played],
      viewIndex: positions.length - 1,
      lastMove: { from: move.from, to: move.to }
    });
  }

  private submit(move: ChessMove, mover: "player" | "bot") {
    const gen = this.gen;
    const matchId = this.state.matchId;
    if (matchId === null) return;
    this.set({ serverBusy: true });
    const uci = moveToUci(move);
    this.deps.api
      .submitPracticeMove(matchId, uci.slice(0, 2), uci.slice(2, 4), uci.length > 4 ? uci[4] : null, mover)
      .then((data) => {
        if (gen !== this.gen) return;
        this.set({ serverBusy: false });
        if (mover === "player" && this.engine) this.engine.applyMove(uci);
        if (data.gameOver) {
          this.deferred = null;
          const r = data.match.result;
          this.set({ status: "over", thinking: false, result: r === "win" || r === "draw" ? r : "loss" });
          return;
        }
        if (mover === "player") {
          this.engineMove();
        } else if (this.deferred) {
          const d = this.deferred;
          this.deferred = null;
          this.submit(d, "player");
        } else {
          this.runPremove();
        }
      })
      .catch((err) => {
        if (gen !== this.gen) return;
        this.deferred = null;
        this.set({ serverBusy: false, error: "Server menolak langkah ini: " + errMsg(err) });
        this.resync();
      });
  }

  private engineMove() {
    const gen = this.gen;
    if (this.away || this.state.status !== "playing") return;
    const engine = this.ensureEngine();
    this.set({ thinking: true });
    engine
      .search(this.deps.searchMs ? this.deps.searchMs() : 2000)
      .then((uci) => {
        if (gen !== this.gen || this.state.status !== "playing") return;
        const mv = findMoveByUci(this.live, uci);
        if (!mv) {
          this.set({ thinking: false, error: "Mesin memberi langkah tidak valid: " + uci });
          return;
        }
        this.set({ thinking: false });
        this.push(mv, "bot");
        this.submit(mv, "bot");
        this.runPremove();
      })
      .catch((err: { kind?: string }) => {
        if (gen !== this.gen) return;
        if (err && (err.kind === "superseded" || err.kind === "terminated")) return;
        this.set({ thinking: false, error: "Mesin gagal: " + errMsg(err) });
      });
  }

  // ---------- premove ----------
  /** Pasang/hapus premove (hanya bermakna saat giliran lawan). */
  setPremove(p: { from: number; to: number } | null) {
    this.set({ premove: p });
  }

  /** Jalankan premove bila ada: langkah ilegal dibuang diam-diam (aturan lama). Boleh saat server sibuk. */
  private runPremove() {
    const p = this.state.premove;
    if (!p) return;
    this.set({ premove: null });
    this.playerMove({ from: p.from, to: p.to }, { allowWhileBusy: true });
  }

  /** Sinkronkan ulang dengan server setelah langkah ditolak. */
  resync() {
    if (this.away) return;
    const gen = this.gen;
    const id = this.state.matchId;
    if (id === null) return;
    this.deps.api
      .getPracticeState(id)
      .then((data) => {
        if (gen !== this.gen) return;
        if (!this.rebuild(data.match)) this.set({ error: "Tidak bisa memulihkan posisi dari server." });
        else this.listeners.forEach((l) => l());
      })
      .catch((err) => {
        if (gen !== this.gen) return;
        this.set({ error: "Tidak bisa menyinkronkan ulang dari server: " + errMsg(err) });
      });
  }

  /**
   * Keluar ke layar Pilih Lawan: hentikan mesin dan batalkan langkah tertunda. Langkah yang sudah
   * dikirim ke server tetap diselesaikan (serverBusy turun sendiri); sesinya tetap aktif di server
   * dan bisa dilanjutkan lewat resume(). Tidak mengubah posisi/riwayat di state.
   */
  leave() {
    this.away = true;
    this.deferred = null;
    this.disposeEngine();
    this.set({ thinking: false, premove: null });
  }

  /** Menyerah di server (galat diabaikan, seperti legacy). Pemanggil lalu memulai permainan baru. */
  async resign(): Promise<void> {
    const id = this.state.matchId;
    if (id === null || this.state.status === "over") return;
    try {
      await this.deps.api.resignPractice(id);
    } catch {
      /* diabaikan */
    }
  }

  // ---------- riwayat ----------
  /** Tampilkan posisi ke-`index` (0 = awal). Langkah pemain hanya diterima saat di posisi live. */
  view(index: number) {
    const n = this.state.positions.length;
    if (n === 0) return;
    const i = Math.max(0, Math.min(n - 1, index));
    const mv = i > 0 ? this.state.moves[i - 1] : null;
    this.set({ viewIndex: i, lastMove: mv ? { from: mv.from, to: mv.to } : null, premove: null });
  }

  clearError() {
    if (this.state.error) this.set({ error: null });
  }

  dispose() {
    this.gen++;
    this.disposeEngine();
    this.listeners.clear();
  }
}
