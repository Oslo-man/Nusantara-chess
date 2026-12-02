import type { ChessCtor, ChessJs, JsMove } from "./chess-js";
import { CATS } from "./categories";
import type { Cat, ReviewReport } from "./categories";
import { detectOpening, emptyMeta, extractGameMeta, isBookLine } from "./openings";
import type { GameMeta } from "./openings";
import { buildPgn } from "./pgn";
import { ReviewTree } from "./tree";
import type { Score, TreeNode } from "./tree";
import { detectSite, loadArchives, loadMonthGames, SEL_ERR } from "./sources";
import type { ArchiveGame, ArchiveMonth, Site } from "./sources";
import type { EngineInfo, PoolControl, ReviewEngine, ReviewSound } from "./engine-bridge";

export type Tab = "import" | "select" | "loading" | "review" | "moves";
export type ImportKind = "chesscom" | "lichess" | "pgn" | "fen";
export const IMPORT_KINDS: ImportKind[] = ["chesscom", "lichess", "pgn", "fen"];

export interface Cell {
  type: string;
  color: "w" | "b";
}

export interface Settings {
  autoAnalyze: boolean;
  showArrow: boolean;
  arrowCount: number;
  autoPlaySpeed: number;
}

export interface Anim {
  key: number;
  from: string;
  to: string;
  extra: { from: string; to: string } | null;
}

export interface ArchiveState {
  site: Site;
  user: string;
  loading: boolean;
  dates: ArchiveMonth[];
  open: number | null;
  games: Record<number, ArchiveGame[]>;
  monthLoading: number | null;
}

export interface ReviewState {
  tab: Tab;
  selectListed: boolean;
  flipped: boolean;
  board: Array<Array<Cell | null>>;
  fen: string;
  turn: "w" | "b";
  lastMove: { from: string; to: string } | null;
  curId: number;
  ply: number;
  curMain: boolean;
  /** simpul/variasi yang berubah -> render ulang daftar langkah */
  rev: number;
  loadedMode: boolean;
  liveBadge: { sq: string; cat: Cat } | null;
  judge: { san: string; cat: Cat } | null;
  best: string;
  pv: string;
  depthText: string;
  evalState: { cp?: number; mate?: number; unknown?: boolean };
  arrows: Array<{ uci: string }> | null;
  settings: Settings;
  autoPlaying: boolean;
  report: ReviewReport | null;
  evals: number[] | null;
  meta: GameMeta | null;
  importedGame: boolean;
  progress: number;
  loadingFmt: string;
  anim: Anim | null;
  engineStatus: string;
  toast: { key: number; msg: string; err: boolean } | null;
  importError: { title: string; msg: string } | null;
  importKind: ImportKind;
  depthMode: "14" | "16" | "custom";
  customDepth: number;
  archive: ArchiveState | null;
  promo: { from: string; to: string } | null;
  scrollKey: number;
}

export interface ReviewApi {
  analyzeGameReview(payload: unknown): Promise<unknown>;
  classifyMoveDetail(payload: unknown): Promise<{ cat: string; sacrifice?: boolean }>;
  getGameDetail(id: string): Promise<{ pgn?: string }>;
  getPublicGameDetail(id: string): Promise<{ pgn?: string }>;
}

export interface ReviewDeps {
  Chess: ChessCtor;
  engine: ReviewEngine;
  sound: ReviewSound;
  api: ReviewApi;
  storage?: { getItem(k: string): string | null; setItem(k: string, v: string): void } | null;
  alert?: (msg: string) => void;
  now?: () => number;
}

const JUDGE_MIN_DEPTH = 10;
const JUDGE_MIN_GAP = 800;
const REVIEW_HANDOFF_KEY = "nusantarachess.reviewHandoff";

const rawScore = (p: EngineInfo): Score => (p.mate !== undefined ? ["mate", String(p.mate)] : ["cp", String(Math.round(p.cp || 0))]);
const sameBest = (best: string | null | undefined, played: string) =>
  !!best && best.slice(0, 4) === played.slice(0, 4) && (best.length < 5 || played.slice(4, 5) === best.slice(4, 5));

interface PendingJudge {
  fenBefore: string; fenAfter: string; moverColor: string; move: unknown; san: string; to: string; node: TreeNode;
  previousSacrifice: boolean; previousStaticEvals: Score[]; beforeSecond: Score | null; previousCaptureSquare: string | null;
  playedUci: string; best: string;
  pendingRaw?: Score; pendingKey?: string; lastKey?: string; lastSentAt?: number; shown?: boolean;
}

/**
 * Inti halaman Game Review (tanpa React/DOM): pohon langkah + variasi, analisis langsung, penilaian langkah,
 * ulasan penuh, impor PGN/FEN/Chess.com/Lichess. Tampilan membaca `getState()` lewat store.
 */
export class ReviewController {
  readonly tree = new ReviewTree();
  readonly game: ChessJs;
  private s: ReviewState;
  private listeners = new Set<() => void>();
  private disposed = false;
  private seq = 0;
  private analysisTimer: ReturnType<typeof setTimeout> | null = null;
  private analysisSeq = 0;
  private judgeTimer: ReturnType<typeof setTimeout> | null = null;
  private judgeSeq = 0;
  private pendingJudge: PendingJudge | null = null;
  private arrowMuteNode: TreeNode | null = null;
  private autoTimer: ReturnType<typeof setTimeout> | null = null;
  private autoStepping = false;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private errTimer: ReturnType<typeof setTimeout> | null = null;
  private selToken = 0;
  private pgnHeader: Record<string, string> | null = null;
  private startReviewAtZero = false;
  private reviewCtl: PoolControl | null = null;
  private lastEval: ReviewState["evalState"] = { cp: 0 };

  constructor(private deps: ReviewDeps) {
    this.game = new deps.Chess();
    const st = this.store();
    const savedMode = st.get("depthMode");
    const savedCustom = Number(st.get("customDepth"));
    const savedFmt = Number(st.get("format"));
    const savedArrows = st.get("gr_arrow_count");
    this.s = {
      tab: "import", selectListed: false, flipped: false, board: [], fen: "", turn: "w", lastMove: null, curId: 0, ply: 0, curMain: true, rev: 0,
      loadedMode: false, liveBadge: null, judge: null, best: "—", pv: "", depthText: "", evalState: { cp: 0 }, arrows: null,
      settings: { autoAnalyze: true, showArrow: true, arrowCount: savedArrows && /^[1-5]$/.test(savedArrows) ? Number(savedArrows) : 3, autoPlaySpeed: 1200 },
      autoPlaying: false, report: null, evals: null, meta: null, importedGame: false, progress: 0, loadingFmt: "PGN", anim: null,
      engineStatus: "", toast: null, importError: null,
      importKind: IMPORT_KINDS[Number.isInteger(savedFmt) ? savedFmt : 0] || "chesscom",
      depthMode: savedMode === "14" || savedMode === "16" || savedMode === "custom" ? savedMode : "16",
      customDepth: savedCustom >= 12 && savedCustom <= 22 ? savedCustom : 18,
      archive: null, promo: null, scrollKey: 0
    };
    this.tree.reset(null);
    this.syncGame();
    this.s = { ...this.s, ...this.view() };
    deps.sound.initSounds();
    deps.engine.onReady = () => {
      if (!this.disposed) this.triggerAnalysis();
    };
    window.addEventListener("nusantara:review-engine-status", this.onEngineStatus);
  }

  // ---------- store ----------
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  };
  getState = () => this.s;
  private patch(p: Partial<ReviewState>) {
    this.s = { ...this.s, ...p };
    this.listeners.forEach((l) => l());
  }
  /** patch + bidik ulang tampilan papan dari `game`/pohon */
  private commit(p: Partial<ReviewState> = {}) {
    this.patch({ ...p, ...this.view(), rev: this.s.rev + 1 });
  }

  private store() {
    const st = this.deps.storage === undefined ? (typeof localStorage === "undefined" ? null : localStorage) : this.deps.storage;
    return {
      get: (k: string): string | null => {
        try {
          return st ? st.getItem(k) : null;
        } catch {
          return null;
        }
      },
      set: (k: string, v: string) => {
        try {
          if (st) st.setItem(k, v);
        } catch {
          /* penyimpanan tidak tersedia */
        }
      }
    };
  }
  /** nilai tersimpan (nama pengguna terakhir per sumber) */
  savedUser(kind: ImportKind): string {
    return kind === "chesscom" ? this.store().get("chesscom") || "" : kind === "lichess" ? this.store().get("lichessorg") || "" : "";
  }

  private view(): Partial<ReviewState> {
    const cur = this.tree.cur;
    const last = this.game.history({ verbose: true }).slice(-1)[0];
    return {
      board: this.game.board(), fen: this.game.fen(), turn: this.game.turn(), lastMove: last ? { from: last.from, to: last.to } : null,
      curId: cur.id, ply: cur.ply, curMain: cur.main
    };
  }

  private alert(msg: string) {
    (this.deps.alert || ((m: string) => alert(m)))(msg);
  }

  // ---------- papan ----------
  private syncGame() {
    const g = this.game;
    g.reset();
    if (this.tree.startFen) g.load(this.tree.startFen);
    for (const n of this.tree.pathTo(this.tree.cur)) {
      if (!n.parent) continue;
      const r = g.move({ from: n.from as string, to: n.to as string, promotion: n.promotion || undefined });
      if (!r) {
        console.error("[gamereview] langkah tidak dapat dimainkan ulang:", n.san);
        break;
      }
    }
  }
  private lastVerbose = (): JsMove | null => this.game.history({ verbose: true }).slice(-1)[0] || null;

  setFlipped(flipped: boolean) {
    this.patch({ flipped });
    if (this.s.arrows && this.s.settings.showArrow) this.patch({ arrows: this.s.arrows.slice() });
  }
  flip() {
    this.setFlipped(!this.s.flipped);
  }

  /** Langkah sah dari kotak (promosi digabung jadi satu entri). */
  legalTargets(from: string): Array<{ to: string; capture: boolean; promotion: boolean }> {
    const seen = new Map<string, { to: string; capture: boolean; promotion: boolean }>();
    for (const m of this.game.moves({ square: from, verbose: true })) {
      if (!seen.has(m.to)) seen.set(m.to, { to: m.to, capture: !!m.captured, promotion: m.flags.includes("p") });
    }
    return Array.from(seen.values());
  }
  canPick(sq: string): boolean {
    const p = this.game.get(sq);
    return !!p && p.color === this.game.turn();
  }

  /** Mulai berinteraksi dengan papan: tampilan "dimuat" berakhir (lencana penilaian langsung menggantikan lencana ulasan). */
  touchBoard() {
    if (this.s.loadedMode || this.s.promo) this.patch({ loadedMode: false, promo: null });
  }

  /** Coba langkah; promosi membuka pemilih. `animate` = false untuk seret (bidak sudah di tujuan). */
  tryMove(from: string, to: string, animate = true): boolean {
    const mv = this.game.moves({ square: from, verbose: true }).find((m) => m.to === to);
    if (!mv) return false;
    if (mv.flags.includes("p")) {
      this.patch({ promo: { from, to } });
      return true;
    }
    return this.performMove(from, to, undefined, animate);
  }
  choosePromotion(piece: string | null) {
    const p = this.s.promo;
    if (!p) return;
    this.patch({ promo: null });
    if (piece) this.performMove(p.from, p.to, piece, true);
  }

  private performMove(from: string, to: string, promo: string | undefined, animate: boolean): boolean {
    const mvOk = this.game.moves({ square: from, verbose: true }).find((m) => m.to === to);
    if (!mvOk) return false;
    const fenBefore = this.game.fen();
    const beforeNode = this.tree.cur;
    const made = this.game.move({ from, to, promotion: promo || "q" }) as JsMove;
    this.deps.sound.sfxFor(made);
    this.clearJudge();
    if (this.s.autoPlaying) this.stopAutoPlay();
    const moveNode = this.tree.recordMove(made);
    const moverColor = made.color;
    const moveInfo = { from: made.from, to: made.to, promotion: made.promotion || null, capturedType: made.captured || null };
    const pathSans = this.tree.pathTo(moveNode).slice(1).map((n) => n.san as string);
    const isBook = isBookLine(pathSans, !!this.tree.startFen);
    const prevScores = this.tree.recentScores(beforeNode);
    const jseq = this.judgeSeq;
    const show = (cat: string) => {
      if (jseq === this.judgeSeq && !this.disposed) this.showJudge(made.san, made.to, cat as Cat);
    };
    if (made.san.includes("#")) {
      moveNode.sc = ["mate"];
      moveNode.scDepth = 999;
      moveNode.best = null;
      this.classify({ fenBefore, fenAfter: this.game.fen(), move: moveInfo, moverColor, isBest: true, isBook: false, staticEval: ["mate"], previousStaticEvals: prevScores || [["cp", "0"]], previousSacrifice: !!beforeNode.sac }, moveNode)
        .then(show)
        .catch(() => show("best"));
    } else if (isBook) {
      this.classify({ fenBefore, fenAfter: this.game.fen(), move: moveInfo, moverColor, isBest: false, isBook: true, staticEval: ["cp", "0"], previousStaticEvals: prevScores || [["cp", "0"]], previousSacrifice: !!beforeNode.sac }, moveNode)
        .then(show)
        .catch(() => show("book"));
    } else if (prevScores && beforeNode.best && (beforeNode.scDepth || 0) >= JUDGE_MIN_DEPTH && !this.game.game_over()) {
      this.pendingJudge = {
        fenBefore, fenAfter: this.game.fen(), moverColor, move: moveInfo, san: made.san, to: made.to, node: moveNode,
        previousSacrifice: !!beforeNode.sac, previousStaticEvals: prevScores, beforeSecond: beforeNode.sc2 || null,
        previousCaptureSquare: beforeNode.san && beforeNode.san.indexOf("x") >= 0 ? beforeNode.to : null,
        playedUci: (made.from + made.to + (made.promotion || "")).toLowerCase(), best: beforeNode.best
      };
    }
    this.commit({ loadedMode: false, anim: animate ? this.animFor(made, false) : this.s.anim });
    this.triggerAnalysis();
    return true;
  }

  private classify(payload: Record<string, unknown>, node?: TreeNode): Promise<string> {
    return this.deps.api.classifyMoveDetail(payload).then((r) => {
      if (node) node.sac = !!r.sacrifice;
      return r.cat;
    });
  }

  private animFor(mv: JsMove, reverse: boolean): Anim {
    let extra: Anim["extra"] = null;
    if (mv.flags && (mv.flags.includes("k") || mv.flags.includes("q"))) {
      const rank = mv.color === "w" ? "1" : "8";
      const rf = (mv.flags.includes("k") ? "h" : "a") + rank;
      const rt = (mv.flags.includes("k") ? "f" : "d") + rank;
      extra = reverse ? { from: rt, to: rf } : { from: rf, to: rt };
    }
    return { key: ++this.seq, from: reverse ? mv.to : mv.from, to: reverse ? mv.from : mv.to, extra };
  }

  // ---------- navigasi ----------
  goToNode(node: TreeNode | undefined | null) {
    if (!node) return;
    if (this.s.autoPlaying && !this.autoStepping) this.stopAutoPlay();
    const from = this.tree.cur;
    const fromMv = from.parent ? this.lastVerbose() : null;
    this.tree.goTo(node);
    this.syncGame();
    this.clearJudge();
    const toMv = node.parent ? this.lastVerbose() : null;
    if (toMv) this.deps.sound.sfxFor(toMv);
    let anim: Anim | null = null;
    if (toMv && node.parent === from) anim = this.animFor(toMv, false);
    else if (fromMv && from.parent === node) anim = this.animFor(fromMv, true);
    this.commit({ loadedMode: true, promo: null, anim });
    this.triggerAnalysis();
    if (this.s.report && this.s.tab === "review") this.switchTab("moves");
  }
  goToId(id: number) {
    this.goToNode(this.tree.get(id));
  }
  gotoPly(n: number) {
    const nodes = this.tree.mainNodes;
    this.goToNode(nodes[Math.max(0, Math.min(nodes.length - 1, n | 0))]);
  }
  goPrev() {
    const P = this.tree.prevTarget();
    if (P) this.goToNode(P);
  }
  goNext() {
    const c = this.tree.nextChildOf(this.tree.cur);
    if (c) this.goToNode(c);
  }
  goStart() {
    this.goToNode(this.tree.root);
  }
  goEnd() {
    this.goToNode(this.tree.endOfLine());
  }
  get hasMoves(): boolean {
    return this.tree.root.children.length > 0;
  }

  // ---------- putar otomatis ----------
  private canStep = () => !!this.tree.nextChildOf(this.tree.cur);
  startAutoPlay() {
    if (!this.hasMoves) return;
    this.patch({ autoPlaying: true });
    this.autoStepping = true;
    try {
      if (!this.canStep()) this.goToNode(this.tree.root);
    } catch (err) {
      console.error(err);
      this.stopAutoPlay();
      return;
    } finally {
      this.autoStepping = false;
    }
    this.autoTimer = setTimeout(this.autoTick, Math.min(this.s.settings.autoPlaySpeed, 400));
  }
  stopAutoPlay() {
    if (this.autoTimer !== null) {
      clearTimeout(this.autoTimer);
      this.autoTimer = null;
    }
    if (this.s.autoPlaying) this.patch({ autoPlaying: false });
  }
  toggleAutoPlay() {
    if (this.s.autoPlaying) this.stopAutoPlay();
    else this.startAutoPlay();
  }
  private autoTick = () => {
    this.autoTimer = null;
    if (!this.s.autoPlaying || this.disposed) return;
    if (!this.canStep()) return this.stopAutoPlay();
    this.autoStepping = true;
    try {
      this.goNext();
    } catch (err) {
      console.error(err);
      this.stopAutoPlay();
      return;
    } finally {
      this.autoStepping = false;
    }
    if (!this.canStep()) return this.stopAutoPlay();
    this.autoTimer = setTimeout(this.autoTick, this.s.settings.autoPlaySpeed);
  };

  // ---------- pengaturan ----------
  setSettings(p: Partial<Settings>) {
    const prev = this.s.settings;
    const next = { ...prev, ...p };
    this.patch({ settings: next });
    if (p.arrowCount !== undefined) {
      this.store().set("gr_arrow_count", String(next.arrowCount));
      this.patch({ arrows: null });
      this.triggerAnalysis();
    }
    if (p.autoPlaySpeed !== undefined && this.s.autoPlaying && this.autoTimer !== null) {
      clearTimeout(this.autoTimer);
      this.autoTimer = setTimeout(this.autoTick, next.autoPlaySpeed);
    }
    if (p.showArrow !== undefined) {
      if (!next.showArrow) {
        this.arrowMuteNode = this.tree.cur;
        this.patch({ arrows: null });
      } else {
        this.arrowMuteNode = null;
        if (next.autoAnalyze) {
          this.patch({ arrows: null });
          this.triggerAnalysis();
        }
      }
    }
    if (p.autoAnalyze !== undefined) this.triggerAnalysis();
  }

  // ---------- analisis langsung ----------
  triggerAnalysis() {
    if (this.analysisTimer) clearTimeout(this.analysisTimer);
    this.showCachedEval();
    this.syncMoverArrow();
    this.analysisTimer = setTimeout(() => this.runAnalysis(), 60);
  }
  /** Tab disembunyikan: hentikan mesin; tampil lagi: lanjutkan. */
  onVisibility(hidden: boolean) {
    if (hidden) {
      this.analysisSeq++;
      if (this.analysisTimer) clearTimeout(this.analysisTimer);
      this.deps.engine.stopAnalysis();
    } else this.triggerAnalysis();
  }
  private showCachedEval() {
    const evals = this.s.evals;
    const cur = this.tree.cur;
    if (!evals || !cur.main) return;
    const v = evals[cur.ply];
    if (v === undefined || v === null) return;
    this.setEval(Math.abs(v) >= 90000 ? { mate: v > 0 ? 1 : -1, unknown: true } : { cp: v });
  }
  private setEval(e: ReviewState["evalState"]) {
    this.lastEval = e;
    this.patch({ evalState: e });
  }
  /** Panah sisi yang baru melangkah (saat panah langsung dimatikan): tunjukkan langkah terbaik yang terlewat. */
  private syncMoverArrow() {
    if (this.s.settings.showArrow) return;
    const n = this.tree.cur;
    if (!n || n === this.arrowMuteNode) return;
    this.arrowMuteNode = null;
    if (!n.parent) {
      if (this.s.arrows) this.patch({ arrows: null });
      return;
    }
    const best = n.parent.best;
    const played = ((n.from || "") + (n.to || "") + (n.promotion || "")).toLowerCase();
    if (!best || sameBest(best, played)) {
      if (this.s.arrows) this.patch({ arrows: null });
      return;
    }
    if (this.s.arrows && this.s.arrows.length === 1 && this.s.arrows[0].uci === best) return;
    this.patch({ arrows: [{ uci: best }] });
  }

  private runAnalysis() {
    if (this.disposed) return;
    const E = this.deps.engine;
    if (!E.isReady()) return;
    const st = this.s.settings;
    if (!st.autoAnalyze) {
      this.analysisSeq++;
      E.stopAnalysis();
      this.patch({ arrows: null });
      this.syncMoverArrow();
      return;
    }
    if (this.game.game_over()) {
      this.analysisSeq++;
      E.stopAnalysis();
      this.patch({ arrows: null, best: "—", pv: "" });
      this.syncMoverArrow();
      return;
    }
    const fen = this.game.fen();
    const turn = this.game.turn();
    const nodeAtStart = this.tree.cur;
    const wantArrows = st.showArrow;
    const nArrows = wantArrows ? st.arrowCount : 1;
    const seq = ++this.analysisSeq;
    this.patch({ best: "berpikir…", pv: "" });
    E.analyze(fen, 0, (m, byPv, idx) => {
      if (seq !== this.analysisSeq || this.disposed) return;
      if (idx === 2 && !m.bound && m.depth && m.depth >= (nodeAtStart.sc2Depth || 0)) {
        nodeAtStart.sc2 = rawScore(m);
        nodeAtStart.sc2Depth = m.depth;
      }
      if (idx === 1 && !m.bound) {
        this.showEval(m, turn);
        this.patch({ depthText: "(d" + (m.depth || "") + ")" });
        if (m.pv) this.patch({ best: this.prettyPV(fen, m.pv.slice(0, 1))[0] || m.pv[0], pv: this.prettyPV(fen, m.pv.slice(0, 6)).join(" ") });
        if (m.depth && m.depth >= (nodeAtStart.scDepth || 0)) {
          nodeAtStart.sc = rawScore(m);
          nodeAtStart.scDepth = m.depth;
          if (m.pv && m.pv[0]) nodeAtStart.best = m.pv[0];
        }
      }
      if (byPv && wantArrows && this.s.settings.showArrow) {
        const arrows: Array<{ uci: string }> = [];
        for (let k = 1; k <= nArrows; k++) {
          const p = byPv[k];
          if (p && p.pv && p.pv[0]) arrows.push({ uci: p.pv[0] });
        }
        if (arrows.length) this.patch({ arrows });
      } else if (idx === 1) this.syncMoverArrow();
      if (idx === 1) this.liveJudgeTick(fen, m);
    }, (_bm, m) => {
      if (seq !== this.analysisSeq || this.disposed) return;
      this.showEval(m, turn);
    }, Math.max(2, nArrows));
  }
  private showEval(m: EngineInfo, turn: "w" | "b") {
    let cp: number;
    if (m.mate !== undefined) cp = (m.mate > 0 ? 1 : -1) * 100000;
    else if (m.cp !== undefined) cp = m.cp;
    else return;
    if (turn === "b") cp = -cp;
    this.setEval(m.mate !== undefined ? { mate: turn === "b" ? -m.mate : m.mate } : { cp });
  }
  private prettyPV(fen: string, uciList: string[]): string[] {
    const tmp = new this.deps.Chess(fen);
    const out: string[] = [];
    for (const u of uciList) {
      const mv = tmp.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.slice(4, 5) || "q" });
      if (!mv) break;
      out.push(mv.san);
    }
    return out;
  }

  private liveJudgeTick(fen: string, m: EngineInfo) {
    const j = this.pendingJudge;
    if (!j || j.fenAfter !== fen || m.bound || !m.depth || m.depth < JUDGE_MIN_DEPTH) return;
    j.pendingRaw = rawScore(m);
    j.pendingKey = j.pendingRaw.join(":");
    if (j.pendingKey === j.lastKey || this.judgeTimer) return;
    const now = (this.deps.now || Date.now)();
    this.judgeTimer = setTimeout(() => this.sendJudge(j), Math.max(0, JUDGE_MIN_GAP - (now - (j.lastSentAt || 0))));
  }
  private sendJudge(j: PendingJudge) {
    this.judgeTimer = null;
    if (this.pendingJudge !== j || !j.pendingRaw || j.pendingKey === j.lastKey) return;
    const raw = j.pendingRaw;
    j.lastKey = j.pendingKey;
    j.lastSentAt = (this.deps.now || Date.now)();
    const mySeq = ++this.judgeSeq;
    this.classify({
      fenBefore: j.fenBefore, fenAfter: j.fenAfter, move: j.move, moverColor: j.moverColor,
      isBest: sameBest(j.best, j.playedUci), isBook: false, staticEval: raw, previousStaticEvals: j.previousStaticEvals,
      previousSacrifice: !!j.previousSacrifice, secondScore: j.beforeSecond || null, previousCaptureSquare: j.previousCaptureSquare || null
    }, j.node)
      .then((cat) => {
        if (mySeq !== this.judgeSeq || this.pendingJudge !== j || this.disposed) return;
        j.shown = true;
        this.showJudge(j.san, j.to, cat as Cat);
      })
      .catch(() => {
        if (this.pendingJudge === j && !j.shown && !this.disposed) {
          j.shown = true;
          this.showJudge(j.san, j.to, "good");
        }
      });
  }
  private showJudge(san: string, sq: string, cat: Cat) {
    if (!CATS[cat]) return;
    const b = this.s.liveBadge;
    if (b && b.sq === sq && b.cat === cat) return;
    this.patch({ liveBadge: { sq, cat }, judge: { san, cat } });
  }
  private clearJudge() {
    this.pendingJudge = null;
    if (this.judgeTimer) clearTimeout(this.judgeTimer);
    this.judgeTimer = null;
    this.judgeSeq++;
    if (this.s.liveBadge || this.s.judge) this.patch({ liveBadge: null, judge: null });
  }

  private onEngineStatus = (e: Event) => {
    const msg = String((e as CustomEvent<string>).detail || "");
    this.patch({ engineStatus: msg });
    if (/gagal dimuat/i.test(msg)) this.patch({ pv: msg + " — analisis tidak tersedia. Periksa koneksi lalu muat ulang halaman." });
  };

  // ---------- tab ----------
  switchTab(tab: Tab) {
    this.patch({ tab });
  }
  /** Klik tab di panel menu (tab "Analisis Game" memulai sesi baru bila sudah ada game/ulasan). */
  clickTab(tab: Tab) {
    if (tab === "import") {
      if (this.s.report || this.s.importedGame) this.resetSession();
      if (this.s.selectListed) this.stopSelecting();
    }
    this.switchTab(tab);
  }

  resetSession(fen?: string | null) {
    if (this.s.autoPlaying) this.stopAutoPlay();
    this.tree.reset(fen || null);
    this.pgnHeader = null;
    this.startReviewAtZero = false;
    this.syncGame();
    this.clearJudge();
    this.commit({ report: null, evals: null, meta: null, importedGame: false, loadedMode: false, arrows: null, selectListed: false, tab: "import", promo: null, archive: null });
    this.triggerAnalysis();
  }

  // ---------- impor ----------
  setImportKind(kind: ImportKind) {
    this.store().set("format", String(IMPORT_KINDS.indexOf(kind)));
    this.patch({ importKind: kind });
  }
  setDepthMode(mode: "14" | "16" | "custom") {
    this.store().set("depthMode", mode);
    this.patch({ depthMode: mode });
  }
  setCustomDepth(d: number) {
    this.store().set("customDepth", String(d));
    this.patch({ customDepth: d });
  }
  get depth(): number {
    return this.s.depthMode === "custom" ? this.s.customDepth : Number(this.s.depthMode);
  }

  showImportError(title: string, msg: string) {
    if (this.errTimer) clearTimeout(this.errTimer);
    this.patch({ importError: { title, msg } });
    this.errTimer = setTimeout(() => this.patch({ importError: null }), 8000);
  }
  hideImportError() {
    if (this.errTimer) clearTimeout(this.errTimer);
    if (this.s.importError) this.patch({ importError: null });
  }

  submitImport(text: string) {
    this.hideImportError();
    const v = text.trim();
    const kind = this.s.importKind;
    if (kind === "chesscom") {
      this.store().set("chesscom", v);
      this.startSelect("chesscom", v);
    } else if (kind === "lichess") {
      this.store().set("lichessorg", v);
      this.startSelect("lichess", v);
    } else if (kind === "pgn") this.analyzePgnText(v);
    else this.fenAnalyze(v);
  }

  loadGameFromPgn(pgn: string): boolean {
    if (!pgn) return false;
    const g = new this.deps.Chess();
    if (!g.load_pgn(pgn, { sloppy: true })) return false;
    const sans = g.history();
    const header = g.header();
    const clean: Record<string, string> = {};
    for (const k of Object.keys(header)) clean[k] = String(header[k]).replace(/\\(["\\])/g, "$1");
    this.pgnHeader = clean;
    const startFen = header.FEN || null;
    const meta = extractGameMeta(header, startFen ? [] : sans);
    if (this.s.autoPlaying) this.stopAutoPlay();
    this.tree.startFen = startFen;
    this.tree.buildFromSans(sans, this.deps.Chess);
    this.startReviewAtZero = true;
    this.syncGame();
    this.clearJudge();
    this.commit({ meta, importedGame: true, report: null, evals: null, promo: null });
    this.gotoPly(sans.length);
    return true;
  }
  analyzePgnText(pgn: string) {
    if (!this.loadGameFromPgn(pgn)) this.showImportError("PGN tidak valid", "PGN tersebut tidak dapat dibaca.");
    else {
      this.scrollToBoard();
      void this.runReview();
    }
  }
  fenAnalyze(fen: string) {
    if (!new this.deps.Chess().load(fen)) {
      this.showImportError("FEN tidak valid", "Periksa kembali kode FEN yang ditempel.");
      return;
    }
    this.resetSession(fen);
    this.switchTab("moves");
  }
  private scrollToBoard() {
    this.patch({ scrollKey: this.s.scrollKey + 1 });
  }

  /** Muat dari query (`savedGameId`, `publicGameId`, `handoff=1`, `scan=1`). Mengembalikan true bila ada sesuatu yang dimuat. */
  async loadFromParams(search: string): Promise<boolean> {
    const params = new URLSearchParams(search);
    const publicGameId = params.get("publicGameId");
    const savedGameId = params.get("savedGameId") || publicGameId;
    const fromHandoff = params.get("handoff") === "1";
    const autoScan = params.get("scan") === "1";
    if (!savedGameId && !fromHandoff) return false;
    let handoff: { pgn?: string; playerColor?: string; ts?: number } | null = null;
    if (fromHandoff) {
      try {
        const raw = sessionStorage.getItem(REVIEW_HANDOFF_KEY);
        handoff = raw ? JSON.parse(raw) : null;
        if (handoff && handoff.ts && Date.now() - handoff.ts > 24 * 3600 * 1000) handoff = null;
      } catch {
        handoff = null;
      }
    }
    let pgn: string | null = null;
    if (savedGameId) {
      try {
        const saved = publicGameId ? await this.deps.api.getPublicGameDetail(publicGameId) : await this.deps.api.getGameDetail(savedGameId);
        pgn = (saved && saved.pgn) || null;
      } catch (err) {
        if (!(handoff && handoff.pgn)) {
          this.alert((err instanceof Error && err.message) || "Gagal memuat game tersimpan.");
          return false;
        }
      }
    }
    if (this.disposed) return false;
    let loaded = pgn ? this.loadGameFromPgn(pgn) : false;
    if (!loaded && handoff && handoff.pgn) loaded = this.loadGameFromPgn(handoff.pgn);
    if (!loaded) {
      this.alert(pgn || (handoff && handoff.pgn) ? "PGN dari game ini tidak dapat dibaca." : "Game tidak ditemukan.");
      return false;
    }
    if (handoff) {
      if (handoff.playerColor) this.setFlipped(handoff.playerColor === "b");
      void this.runReview();
    } else if (savedGameId && autoScan) {
      void this.runReview();
    }
    this.scrollToBoard();
    return true;
  }

  // ---------- arsip Chess.com / Lichess ----------
  startSelect(site: Site, raw: string) {
    const d = detectSite(raw);
    if (!d.user) {
      this.showImportError(SEL_ERR.user[0], "Masukkan nama pengguna " + (site === "lichess" ? "Lichess" : "Chess.com") + ".");
      return;
    }
    const useSite = d.site || site;
    const token = ++this.selToken;
    this.patch({ archive: { site: useSite, user: d.user, loading: true, dates: [], open: null, games: {}, monthLoading: null }, selectListed: true, tab: "select" });
    loadArchives(useSite, d.user)
      .then((dates) => {
        if (token !== this.selToken || !this.s.archive) return;
        this.patch({ archive: { ...this.s.archive, loading: false, dates } });
      })
      .catch(() => {
        if (token === this.selToken) this.failSelecting(SEL_ERR.user, useSite === "lichess");
      });
  }
  stopSelecting() {
    this.selToken++;
    this.patch({ selectListed: false, archive: null });
  }
  cancelSelecting() {
    this.stopSelecting();
    this.switchTab("import");
  }
  private failSelecting(err: string[], withApi?: boolean) {
    this.stopSelecting();
    this.switchTab("import");
    this.showImportError(err[0], err[1] + (withApi ? " " + SEL_ERR.api[0] + ". " + SEL_ERR.api[1] : ""));
  }
  toggleMonth(i: number) {
    const a = this.s.archive;
    if (!a) return;
    const open = a.open === i ? null : i;
    this.patch({ archive: { ...a, open } });
    if (open !== null) void this.loadMonth(open);
  }
  private async loadMonth(i: number) {
    const token = this.selToken;
    let a = this.s.archive;
    if (!a || a.games[i]) return;
    this.patch({ archive: { ...a, monthLoading: i } });
    try {
      const games = await loadMonthGames(a.site, a.dates[i].url);
      if (token !== this.selToken || !this.s.archive) return;
      a = this.s.archive;
      this.patch({ archive: { ...a, games: { ...a.games, [i]: games }, monthLoading: null } });
    } catch {
      if (token === this.selToken) this.failSelecting(SEL_ERR.games, a.site === "lichess");
    }
  }
  openArchiveGame(g: ArchiveGame) {
    const a = this.s.archive;
    if (!a) return;
    if (!this.loadGameFromPgn(g.pgn)) {
      this.showImportError("PGN tidak valid", "Permainan ini tidak dapat dibaca.");
      return;
    }
    const me = a.user.toLowerCase();
    const blackIsUser = String(g.blackName).toLowerCase() === me && String(g.whiteName).toLowerCase() !== me;
    this.setFlipped(blackIsUser);
    this.patch({ selectListed: false });
    this.scrollToBoard();
    void this.runReview();
  }

  // ---------- ulasan penuh ----------
  cancelReview() {
    const c = this.reviewCtl;
    if (!c) return;
    c.cancelled = true;
    if (c.abortCloud) c.abortCloud();
    if (c.cancel) c.cancel();
  }

  async runReview() {
    const fullHistory = this.tree.fullHistory;
    if (!fullHistory.length) {
      this.alert("Belum ada langkah. Muat permainan lewat panel Analisis Game atau coba langkah langsung di papan.");
      return;
    }
    const depth = this.depth;
    const wasLocked = this.tree.locked;
    this.tree.locked = true;
    const ctl: PoolControl = { cancel: null, cancelled: false };
    this.reviewCtl = ctl;
    const prevTab: Tab = this.s.tab === "loading" ? "moves" : this.s.tab;
    const fmtLabel = this.s.importedGame ? (this.s.importKind === "chesscom" || this.s.importKind === "lichess" ? "PGN" : this.s.importKind.toUpperCase()) : "PAPAN";
    this.patch({ progress: 0, loadingFmt: fmtLabel, tab: "loading" });
    const abort = () => {
      this.tree.locked = wasLocked;
      this.patch({ progress: 0, tab: prevTab });
    };
    try {
      const Chess = this.deps.Chess;
      const base = new Chess();
      if (this.tree.startFen) base.load(this.tree.startFen);
      const fens = [base.fen()];
      const verbose: JsMove[] = [];
      for (const san of fullHistory) {
        verbose.push(base.move(san) as JsMove);
        fens.push(base.fen());
      }
      const n = verbose.length;
      const isCustomStart = !!this.tree.startFen;
      const meta = this.s.meta || (isCustomStart ? emptyMeta() : extractGameMeta({}, fullHistory));
      this.patch({ meta, progress: 2 });
      const cloudAbort = new AbortController();
      ctl.abortCloud = () => cloudAbort.abort();
      const cloudP: Promise<boolean[]> = isCustomStart
        ? Promise.resolve(new Array(fens.length).fill(false))
        : this.deps.engine.cloudBook(fens, 12, 4000, cloudAbort.signal).catch(() => new Array(fens.length).fill(false));
      const res = await this.deps.engine.analyzePool(fens, depth, 2, (done, total) => this.patch({ progress: Math.round((done / total) * 100) }), null, ctl);
      const bookHits = await cloudP;
      if (ctl.cancelled || !res || this.disposed) return abort();
      const evals = res.map((r) => (r ? r.ev : 0));
      const bestUci = res.slice(0, n).map((r) => (r ? r.bm : null));
      const scores = res.map((r) => (r && r.se ? r.se : ["cp", "0"]));
      const secondEvals = res.slice(0, n).map((r) => (r && r.second !== null && r.second !== undefined ? r.second : null));
      const report = (await this.deps.api.analyzeGameReview({
        fens,
        moves: verbose.map((mv) => ({ from: mv.from, to: mv.to, promotion: mv.promotion || null, captured: !!mv.captured, capturedType: mv.captured || null })),
        evals, bestUci, secondEvals, scores, bookHits, bookPlies: meta.bookPlies || 0, isCustomStart
      })) as ReviewReport;
      if (ctl.cancelled || this.disposed) return abort();
      for (let i = 0; i <= n; i++) {
        const nd = this.tree.mainNodes[i];
        if (!nd) continue;
        nd.sc = scores[i];
        nd.scDepth = depth;
        nd.sc2 = i < n && res[i] && res[i].se2 ? (res[i].se2 as Score) : null;
        nd.sc2Depth = depth;
        nd.best = i < n ? bestUci[i] || null : null;
        if (i > 0 && report.reviewData && report.reviewData[i - 1]) nd.sac = !!report.reviewData[i - 1].sacrifice;
      }
      this.reviewCtl = null;
      this.commit({ report, evals, progress: 0, tab: "review" });
      if (this.startReviewAtZero) {
        this.startReviewAtZero = false;
        this.gotoPly(0);
        this.switchTab("review");
      }
    } catch (err) {
      console.error(err);
      abort();
      this.alert(err && (err as Error).message ? (err as Error).message : "Gagal menjalankan ulasan permainan. Pastikan server berjalan.");
    }
  }

  // ---------- keluaran ----------
  buildPgn(): string {
    return buildPgn(this.tree, this.pgnHeader, this.deps.Chess);
  }
  toast(msg: string, err = false) {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.patch({ toast: { key: ++this.seq, msg, err } });
    this.toastTimer = setTimeout(() => this.patch({ toast: null }), err ? 3500 : 2200);
  }
  /** Nama pembukaan terdeteksi dari jalur utama saat ini (untuk tampilan) */
  openingNow(): string | null {
    const hit = this.tree.startFen ? null : detectOpening(this.tree.fullHistory);
    return hit ? hit.name : null;
  }

  dispose() {
    this.disposed = true;
    this.selToken++;
    this.analysisSeq++;
    [this.analysisTimer, this.judgeTimer, this.autoTimer, this.toastTimer, this.errTimer].forEach((t) => t && clearTimeout(t));
    try {
      this.deps.engine.stopAnalysis();
    } catch {
      /* mesin belum siap */
    }
    this.cancelReview();
    this.deps.engine.onReady = undefined;
    window.removeEventListener("nusantara:review-engine-status", this.onEngineStatus);
    this.listeners.clear();
  }
}
