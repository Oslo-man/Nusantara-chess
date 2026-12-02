import type { JsPiece } from "../review/chess-js";

export type Color = "w" | "b";

/** Satu puzzle yang dimainkan. `fen` = posisi dengan pemain yang harus melangkah (langkah pembuka lawan sudah dimainkan). */
export interface PuzzleInfo {
  id: string;
  fen: string;
  /** langkah solusi UCI (termasuk langkah pembuka lawan); kosong bila server tidak mengirimnya */
  moves: string[];
  rating: number;
  themes: string;
  playerColor: Color;
  totalMoves: number;
}

export interface WrongMove {
  expected: string;
  moveIndex: number;
}

export interface PlayedPuzzle {
  puzzle: PuzzleInfo;
  solved: boolean;
  attempts: number;
  timeSpent: number;
  wrongMoves: WrongMove[];
}

export type Board64 = Array<JsPiece | null>;

export interface SquareMark {
  from: string;
  to: string;
}

export interface FeedbackMsg {
  /** kunci terjemahan */
  key: string;
  /** teks tambahan setelah terjemahan (mis. langkah yang diketik) */
  suffix?: string;
  type: "neutral" | "correct" | "wrong" | "solved";
}

export interface PieceAnim {
  id: number;
  from: string;
  to: string;
  /** kunci bidak gaya lama: "wP", "bN", ... */
  pieceKey: string;
  duration: number;
}

export interface PendingPromotion {
  from: string;
  to: string;
  color: Color;
}

// ---- API server ----

export interface NextPuzzleFilters {
  themeFilter: string[];
  themeMatchAll: boolean;
  colorChoice: "white" | "black" | "mixed";
  pieceCountMin: number;
  pieceCountMax: number;
  currentRating: number;
  ratingIncrease: number;
}

export interface PuzzleSessionResponse {
  sessionId: string;
  puzzleId: string;
  fen: string;
  rating: number;
  themes: string;
  totalMoves: number;
  playerColor: Color;
}

export interface PuzzleMoveResponse {
  correct: boolean;
  solved?: boolean;
  moveIndex: number;
  fen: string;
}

export interface PuzzleApi {
  nextPuzzle(filters: NextPuzzleFilters): Promise<PuzzleSessionResponse>;
  dailyPuzzle(): Promise<PuzzleSessionResponse>;
  submitPuzzleMove(sessionId: string, from: string, to: string, promotion: string | null): Promise<PuzzleMoveResponse>;
  puzzleHint(sessionId: string): Promise<{ fromSquare: string }>;
}

// ---- util papan ----

export const FILES = "abcdefgh";

/** idx 0 = a8 ... 63 = h1 (urutan sama dengan papan tampilan, putih di bawah). */
export function squareName(idx: number): string {
  return FILES[idx % 8] + (8 - Math.floor(idx / 8));
}

export function squareIndex(sq: string): number {
  return (8 - parseInt(sq[1], 10)) * 8 + (sq.charCodeAt(0) - 97);
}

export function pieceKey(p: { color: Color; type: string }): string {
  return p.color + p.type.toUpperCase();
}

export function isPromotionTarget(piece: { color: Color; type: string } | null, to: string): boolean {
  if (!piece || piece.type !== "p") return false;
  const rank = to[1];
  return (piece.color === "w" && rank === "8") || (piece.color === "b" && rank === "1");
}
