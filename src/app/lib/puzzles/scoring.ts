/** Penilaian performa sesi puzzle (rating performa ala Elo). Murni, tanpa DOM. */

export interface PerformanceResult {
  puzzleRating: number;
  solved: boolean;
  timeSpent: number;
  attempts: number;
  usedThemeHint: boolean;
  usedPieceHint: boolean;
}

const TIME_BONUS_ANCHORS: Array<[number, number]> = [
  [1, 1000],
  [10, 500],
  [60, 100],
  [180, 0],
  [300, -50],
  [600, -100]
];

export function getTimeBonus(seconds: number): number {
  const first = TIME_BONUS_ANCHORS[0];
  const last = TIME_BONUS_ANCHORS[TIME_BONUS_ANCHORS.length - 1];
  if (seconds <= first[0]) return first[1];
  if (seconds >= last[0]) return last[1];
  for (let i = 0; i < TIME_BONUS_ANCHORS.length - 1; i++) {
    const [t0, b0] = TIME_BONUS_ANCHORS[i];
    const [t1, b1] = TIME_BONUS_ANCHORS[i + 1];
    if (seconds >= t0 && seconds <= t1) {
      const fraction = (Math.log(seconds) - Math.log(t0)) / (Math.log(t1) - Math.log(t0));
      return b0 + fraction * (b1 - b0);
    }
  }
  return 0;
}

export function getActualScore(r: PerformanceResult): number {
  if (!r.solved) return 0;
  let score = 1.0;
  const hadWrong = r.attempts > 0;
  if (r.usedThemeHint && r.usedPieceHint) score = 0.2;
  else if (r.usedPieceHint) score = 0.3;
  else if (r.usedThemeHint) score = 0.6;
  else if (hadWrong) score = 0.3;
  if (hadWrong && (r.usedThemeHint || r.usedPieceHint)) score = Math.max(score * 0.5, 0.1);
  return score;
}

export function getEffectiveRating(r: PerformanceResult): number {
  return r.puzzleRating + getTimeBonus(r.timeSpent);
}

export function getExpectedScore(playerRating: number, effectiveRating: number): number {
  return 1 / (1 + Math.pow(10, (effectiveRating - playerRating) / 400));
}

/** Pencarian biner rating yang membuat skor harapan = skor nyata. null bila belum ada hasil. */
export function calculatePerformanceRating(results: PerformanceResult[]): number | null {
  if (results.length === 0) return null;
  const actualTotal = results.reduce((sum, r) => sum + getActualScore(r), 0);
  if (actualTotal === 0) return 0;
  let lo = 0;
  let hi = 4000;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    const expected = results.reduce((sum, r) => sum + getExpectedScore(mid, getEffectiveRating(r)), 0);
    if (expected < actualTotal) lo = mid;
    else hi = mid;
  }
  return Math.round((lo + hi) / 2);
}

export function formatTime(seconds: number): string {
  if (!seconds || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return mins + ":" + (secs < 10 ? "0" : "") + secs;
}

/** Skala batang evaluasi 0..100 (persen tinggi bagian putih/pemain). */
export function evalToPercent(evalStr: string): number {
  if (evalStr.includes("M")) return evalStr.startsWith("+") ? 100 : 0;
  const cp = parseFloat(evalStr);
  return Math.max(0, Math.min(100, Math.round(50 + cp * 12.5)));
}
