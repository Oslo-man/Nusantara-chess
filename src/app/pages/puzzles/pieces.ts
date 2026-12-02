import { getPieceSvg } from "../../lib/runtime";

let cache: Record<string, string> | null = null;
let boardCache: Record<string, string> | null = null;

/** Bidak gaya lama, kunci "wP"/"bN"... (HTML <img>). Null bila skrip piece-set belum dimuat. */
export function puzzlePieces(): Record<string, string> {
  if (cache) return cache;
  const lower = getPieceSvg();
  const out: Record<string, string> = {};
  for (const c of ["w", "b"]) for (const t of ["K", "Q", "R", "B", "N", "P"]) out[c + t] = lower[c + t.toLowerCase()] || "";
  if (Object.keys(lower).length > 0) cache = out;
  return out;
}

/** Sama, tetapi <img> memakai class `piece` tambahan (ukuran 85% di dalam kotak papan). */
export function boardPieces(): Record<string, string> {
  if (boardCache) return boardCache;
  const base = puzzlePieces();
  const out: Record<string, string> = {};
  for (const k of Object.keys(base)) out[k] = base[k].replace('class="piece-img"', 'class="piece-img piece"');
  if (cache) boardCache = out;
  return out;
}
