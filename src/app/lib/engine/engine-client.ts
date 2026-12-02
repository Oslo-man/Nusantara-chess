/**
 * Pembungkus Web Worker mesin catur (vendor/chess-engines/*.js). Protokol (sama untuk semua mesin):
 *   masuk : "go" (permainan baru) | "position <fen>" | "search <ms>" | "analyze" | "<uci>" (sinkronkan langkah)
 *   keluar: "<uci>" (hasil search) | "pv <info>" | "message <teks>" (galat, mis. FEN tidak valid)
 */
export interface WorkerLike {
  postMessage(data: string): void;
  terminate(): void;
  onmessage: ((e: { data: unknown }) => void) | null;
}

export type WorkerFactory = (file: string) => WorkerLike;

const defaultFactory: WorkerFactory = (file) => new Worker(file) as unknown as WorkerLike;

export class EngineError extends Error {
  constructor(message: string, readonly kind: "engine" | "terminated" | "superseded") {
    super(message);
  }
}

interface Pending {
  resolve: (uci: string) => void;
  reject: (err: EngineError) => void;
}

export class EngineClient {
  private worker: WorkerLike;
  private pending: Pending | null = null;
  private infoListeners = new Set<(text: string) => void>();
  private moveListeners = new Set<(uci: string) => void>();
  private terminated = false;

  constructor(file: string, createWorker: WorkerFactory = defaultFactory) {
    this.worker = createWorker(file);
    this.worker.onmessage = (e) => this.onMessage(e.data);
  }

  private onMessage(data: unknown): void {
    if (typeof data !== "string") return;
    if (data.startsWith("pv")) {
      this.emitInfo(data.slice(3));
    } else if (data.startsWith("message")) {
      const text = data.slice(8);
      const p = this.pending;
      this.pending = null;
      if (p) p.reject(new EngineError(text, "engine"));
      else this.emitInfo(text);
    } else {
      const p = this.pending;
      this.pending = null;
      if (p) p.resolve(data);
      else this.moveListeners.forEach((l) => l(data));
    }
  }

  private emitInfo(text: string): void {
    this.infoListeners.forEach((l) => l(text));
  }

  private send(data: string): void {
    if (this.terminated) throw new EngineError("Mesin sudah dihentikan.", "terminated");
    this.worker.postMessage(data);
  }

  /** Info pencarian ("pv ...") dan pesan galat tanpa pencarian aktif. Mengembalikan fungsi berhenti-berlangganan. */
  onInfo(listener: (text: string) => void): () => void {
    this.infoListeners.add(listener);
    return () => {
      this.infoListeners.delete(listener);
    };
  }

  /** Langkah yang datang tanpa `search` aktif (mis. saat mode analisis). */
  onMove(listener: (uci: string) => void): () => void {
    this.moveListeners.add(listener);
    return () => {
      this.moveListeners.delete(listener);
    };
  }

  newGame(): void {
    this.send("go");
  }

  setPosition(fen: string): void {
    this.send("position " + fen);
  }

  /** Beri tahu mesin langkah (UCI) yang dimainkan di papan sebenarnya agar papan internalnya tetap sinkron. */
  applyMove(uci: string): void {
    this.send(uci);
  }

  /** Minta satu langkah; resolve dengan string UCI. Pencarian baru menolak pencarian sebelumnya. */
  search(ms: number): Promise<string> {
    if (this.terminated) return Promise.reject(new EngineError("Mesin sudah dihentikan.", "terminated"));
    if (this.pending) this.pending.reject(new EngineError("Digantikan pencarian baru.", "superseded"));
    return new Promise<string>((resolve, reject) => {
      this.pending = { resolve, reject };
      this.worker.postMessage("search " + Math.max(1, Math.round(ms)));
    });
  }

  analyze(): void {
    this.send("analyze");
  }

  terminate(): void {
    if (this.terminated) return;
    this.terminated = true;
    this.worker.terminate();
    const p = this.pending;
    this.pending = null;
    if (p) p.reject(new EngineError("Mesin dihentikan.", "terminated"));
  }
}
