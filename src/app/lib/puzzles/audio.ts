/** Suara puzzle lewat Web Audio: langkah dari berkas mp3, efek (benar/salah/waktu habis) disintesis. Tanpa DOM. */

export type MoveSoundKey = "move" | "capture" | "check" | "castle" | "promote";

const SOUND_FILES: Record<MoveSoundKey, string> = {
  move: "/sounds/move-self.mp3",
  capture: "/sounds/capture.mp3",
  check: "/sounds/move-check.mp3",
  castle: "/sounds/castle.mp3",
  promote: "/sounds/promote.mp3"
};

export interface MoveSoundInfo {
  piece: string;
  captured?: string | null;
  flags?: string;
  promotion?: string;
  isCheck?: boolean;
}

export function resolveMoveSoundKey(info: MoveSoundInfo): MoveSoundKey {
  const flags = info.flags || "";
  if (info.promotion && info.piece === "p") return "promote";
  if (flags.includes("k") || flags.includes("q")) return "castle";
  if (info.isCheck) return "check";
  if (info.captured) return "capture";
  return "move";
}

/** Info suara dari langkah chess.js (SAN memuat + / # bila skak). */
export function soundInfoFromMove(m: { piece: string; captured?: string; flags?: string; promotion?: string; san?: string }): MoveSoundInfo {
  return {
    piece: m.piece,
    captured: m.captured || null,
    flags: m.flags || "",
    promotion: m.promotion,
    isCheck: !!(m.san && (m.san.includes("+") || m.san.includes("#")))
  };
}

interface AudioFlags {
  moves: boolean;
  effects: boolean;
}

type Ctx = AudioContext;

export class PuzzleAudio {
  private ctx: Ctx | null = null;
  private buffers: Partial<Record<MoveSoundKey, AudioBuffer>> = {};
  private loading: Partial<Record<MoveSoundKey, Promise<void>>> = {};

  constructor(private flags: () => AudioFlags) {}

  private getCtx(): Ctx | null {
    if (!this.ctx) {
      try {
        const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
        const Ctor = w.AudioContext || w.webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => undefined);
    return this.ctx;
  }

  /** Mulai memuat berkas suara langkah (aman dipanggil berulang). */
  init(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    (Object.keys(SOUND_FILES) as MoveSoundKey[]).forEach((key) => {
      if (this.buffers[key] || this.loading[key]) return;
      this.loading[key] = fetch(SOUND_FILES[key])
        .then((res) => res.arrayBuffer())
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => {
          this.buffers[key] = buffer;
        })
        .catch(() => {
          delete this.loading[key];
        });
    });
  }

  private playBufferAt(key: MoveSoundKey, startAt?: number | null): number | null {
    const ctx = this.getCtx();
    if (!ctx) return null;
    const t = startAt !== undefined && startAt !== null ? startAt : ctx.currentTime;
    const buffer = this.buffers[key];
    if (!buffer) {
      this.init();
      return t;
    }
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = 1.0;
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start(t);
    } catch {
      /* abaikan */
    }
    return t;
  }

  /** Suara langkah; mengembalikan waktu mulai (dipakai menjadwalkan efek sesudahnya) atau null bila dimatikan. */
  playMove(info: MoveSoundInfo): number | null {
    if (!this.flags().moves) return null;
    this.init();
    return this.playBufferAt(resolveMoveSoundKey(info));
  }

  private tones(startAt: number | null | undefined, build: (ctx: Ctx, now: number) => void): void {
    if (!this.flags().effects) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const requested = startAt !== undefined && startAt !== null ? startAt : ctx.currentTime;
      build(ctx, Math.max(requested, ctx.currentTime));
    } catch {
      /* abaikan */
    }
  }

  playSolved(startAt?: number | null): void {
    this.tones(startAt, (ctx, now) => {
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const t = now + i * 0.09;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.4);
      });
    });
  }

  playWrong(startAt?: number | null): void {
    this.tones(startAt, (ctx, now) => {
      [440, 330].forEach((freq, i) => {
        const t = now + i * 0.1;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.92, t + 0.15);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.22);
      });
    });
  }

  playTimeUp(startAt?: number | null): void {
    this.tones(startAt, (ctx, now) => {
      [220, 277, 220, 277, 220, 277, 220, 277, 220, 277, 220, 277].forEach((freq, i) => {
        const t = now + i * 0.08;
        const osc = ctx.createOscillator();
        osc.type = "square";
        osc.frequency.setValueAtTime(freq, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.08);
      });
    });
  }

  dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}

/** Antarmuka suara yang dipakai controller (memudahkan tes dengan versi palsu). */
export type PuzzleSound = Pick<PuzzleAudio, "init" | "playMove" | "playSolved" | "playWrong" | "playTimeUp">;
