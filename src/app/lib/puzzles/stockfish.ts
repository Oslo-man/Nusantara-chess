import type { ChessCtor } from "../review/chess-js";

const SF_CDN = "https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js";
const DEPTH = 24;

export interface SfLine {
  eval: string;
  moves: string[];
}

/** Teks status: kunci terjemahan (`key`) atau teks langsung (`text`, mis. "#" atau "½–½"). */
export type SfStatus = { key: string } | { text: string };

export interface SfSnapshot {
  status: SfStatus | null;
  lines: SfLine[];
  /** teks evaluasi baris utama (mis. "+0.8", "-M3"), null bila belum ada */
  evalStr: string | null;
}

export interface SfDeps {
  Chess: ChessCtor;
  /** warna pemain puzzle; evaluasi ditampilkan dari sudut pandang pemain */
  playerColor: () => "w" | "b";
  onChange: (snap: SfSnapshot) => void;
  createWorker?: (code: string) => Worker;
  fetchCode?: () => Promise<string>;
  threads?: () => number;
}

/** Pembungkus Stockfish (Web Worker dari CDN) untuk mode analisis ulasan puzzle. Tanpa DOM. */
export class SfAnalyzer {
  private worker: Worker | null = null;
  private ready = false;
  private lines: SfLine[] = [];
  private pendingFen: string | null = null;
  private pendingAnalysis: { fen: string; gen: number } | null = null;
  private generation = 0;
  private activeGeneration = 0;
  private analyzing = false;
  private status: SfStatus | null = null;
  private evalStr: string | null = null;
  private starting = false;

  constructor(private deps: SfDeps) {}

  private emit(): void {
    this.deps.onChange({ status: this.status, lines: this.lines.filter(Boolean), evalStr: this.evalStr });
  }

  private setStatus(s: SfStatus | null): void {
    this.status = s;
    this.emit();
  }

  /** Analisis posisi `fen`; memuat mesin bila belum ada. */
  analyze(fen: string): void {
    if (this.worker && this.ready) {
      this.analyzePosition(fen);
    } else {
      this.pendingFen = fen;
      void this.init();
    }
  }

  private async init(): Promise<void> {
    if (this.worker || this.starting) return;
    this.starting = true;
    this.setStatus({ key: "loadingStockfish" });
    try {
      const code = this.deps.fetchCode
        ? await this.deps.fetchCode()
        : await fetch(SF_CDN).then((r) => {
            if (!r.ok) throw new Error("HTTP " + r.status);
            return r.text();
          });
      const worker = this.deps.createWorker
        ? this.deps.createWorker(code)
        : (() => {
            const url = URL.createObjectURL(new Blob([code], { type: "application/javascript" }));
            const w = new Worker(url);
            URL.revokeObjectURL(url);
            return w;
          })();
      this.worker = worker;
      worker.onmessage = (e: MessageEvent) => this.onMessage(String(e.data));
      worker.onerror = (err) => {
        console.error("Stockfish Worker Fehler:", err);
        this.setStatus({ key: "stockfishError" });
      };
      worker.postMessage("uci");
      worker.postMessage("setoption name MultiPV value 3");
      worker.postMessage("setoption name Hash value 64");
      worker.postMessage("setoption name Threads value " + (this.deps.threads ? this.deps.threads() : navigator.hardwareConcurrency || 2));
      worker.postMessage("isready");
    } catch (err) {
      console.error("Stockfish laden fehlgeschlagen:", err);
      this.setStatus({ key: "stockfishUnavailable" });
    } finally {
      this.starting = false;
    }
  }

  /** Dipanggil dengan baris keluaran UCI dari worker (dibuka untuk tes). */
  onMessage(line: string): void {
    if (line === "readyok") {
      this.ready = true;
      this.setStatus({ key: "analyzing" });
      if (this.pendingFen) {
        const fen = this.pendingFen;
        this.pendingFen = null;
        this.analyzePosition(fen);
      }
      return;
    }
    if (line.startsWith("bestmove")) {
      this.analyzing = false;
      if (this.pendingAnalysis) {
        const { fen, gen } = this.pendingAnalysis;
        this.pendingAnalysis = null;
        if (this.generation === gen && this.worker) {
          this.activeGeneration = gen;
          this.worker.postMessage("position fen " + fen);
          this.worker.postMessage("go depth " + DEPTH);
          this.analyzing = true;
        }
      }
      return;
    }
    if (!line.startsWith("info")) return;
    if (this.generation !== this.activeGeneration) return;

    const pv = line.match(/multipv (\d+)/);
    const sc = line.match(/score (cp|mate) (-?\d+)/);
    const mv = line.match(/ pv (.+)/);
    if (!pv || !sc || !mv) return;

    const pvNum = parseInt(pv[1], 10);
    const scVal = parseInt(sc[2], 10);
    const fen = this.currentFen;
    const side = fen && fen.split(" ")[1] === "b" ? "b" : "w";
    const whiteVal = side === "b" ? -scVal : scVal;
    const playerVal = this.deps.playerColor() === "b" ? -whiteVal : whiteVal;
    let evalStr: string;
    if (sc[1] === "mate") {
      evalStr = (playerVal > 0 ? "+" : "") + "M" + Math.abs(playerVal);
    } else {
      const cp = playerVal / 100;
      evalStr = (cp > 0 ? "+" : "") + cp.toFixed(1);
    }
    this.lines[pvNum - 1] = { eval: evalStr, moves: mv[1].trim().split(" ") };
    if (pvNum === 1) this.evalStr = evalStr;
    if (this.lines.filter(Boolean).length > 0) this.status = null;
    this.emit();
  }

  private currentFen: string | null = null;

  private analyzePosition(fen: string): void {
    if (!this.worker) return;
    if (!this.ready) {
      this.pendingFen = fen;
      return;
    }
    this.currentFen = fen;
    this.generation++;
    const gen = this.generation;
    this.lines = [];
    this.emit();

    const tmp = new this.deps.Chess(fen);
    if (tmp.game_over()) {
      if (this.analyzing) this.worker.postMessage("stop");
      this.analyzing = false;
      this.pendingAnalysis = null;
      this.activeGeneration = gen;
      if (tmp.in_checkmate()) {
        const winner = tmp.turn() === "w" ? "b" : "w";
        this.evalStr = (winner === this.deps.playerColor() ? "+" : "-") + "M0";
        this.setStatus({ text: "#" });
      } else {
        this.evalStr = "0.0";
        this.setStatus({ text: "\u00bd\u2013\u00bd" });
      }
      return;
    }

    if (this.analyzing) {
      this.pendingAnalysis = { fen, gen };
      this.worker.postMessage("stop");
    } else {
      this.activeGeneration = gen;
      this.worker.postMessage("position fen " + fen);
      this.worker.postMessage("go depth " + DEPTH);
      this.analyzing = true;
      this.setStatus({ key: "analyzing" });
    }
  }

  /** Hentikan pencarian berjalan (mesin tetap hidup). */
  stop(): void {
    if (this.worker && this.ready) this.worker.postMessage("stop");
    this.analyzing = false;
    this.pendingAnalysis = null;
  }

  /** Hentikan dan matikan worker; hasil tampilan dikosongkan. */
  terminate(): void {
    this.stop();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.ready = false;
    }
    this.pendingFen = null;
    this.lines = [];
    this.status = null;
    this.evalStr = null;
    this.currentFen = null;
    this.emit();
  }

  /** Kosongkan hasil tampilan tanpa mematikan mesin (ganti posisi/mode). */
  reset(): void {
    this.lines = [];
    this.status = null;
    this.evalStr = null;
    this.emit();
  }
}
