import { reviewEngine } from "./review-engine";
import { initSounds, sfx, sfxFor } from "./review-sound";
import type { Score } from "./tree";

/** Info satu variasi mesin (satu baris `info ... multipv N`). */
export interface EngineInfo {
  depth?: number;
  cp?: number;
  mate?: number;
  bound?: boolean;
  pv?: string[];
}

export interface PoolResult {
  ev: number;
  bm: string | null;
  second: number | null;
  se: Score;
  se2?: Score | null;
}

export interface PoolControl {
  cancel: (() => void) | null;
  cancelled: boolean;
  abortCloud?: () => void;
}

/** Antarmuka mesin analisis (implementasi: review-engine.ts). */
export interface ReviewEngine {
  initEngine(): void;
  recoverEngine(): void;
  isReady(): boolean;
  getLabel(): string;
  onReady?: () => void;
  analyze(
    fen: string,
    depth: number,
    onInfo: (m: EngineInfo, byPv: Record<string, EngineInfo>, idx: number) => void,
    onDone: (bestMove: string, m: EngineInfo, byPv: Record<string, EngineInfo>) => void,
    multipv?: number
  ): void;
  stopAnalysis(): void;
  analyzePool(fens: string[], depth: number, mpv: number, onProgress: (done: number, total: number) => void, preset: unknown, ctl: PoolControl): Promise<PoolResult[] | null>;
  cloudBook(fens: string[], maxPlies: number, timeoutMs: number, signal?: AbortSignal): Promise<boolean[]>;
  setStatus(s: string): void;
}

export interface ReviewSound {
  initSounds(): void;
  sfx(type: string): void;
  sfxFor(mv: unknown): void;
}

export function getReviewEngine(): ReviewEngine {
  return reviewEngine;
}

export function getReviewSound(): ReviewSound {
  return { initSounds, sfx, sfxFor };
}
