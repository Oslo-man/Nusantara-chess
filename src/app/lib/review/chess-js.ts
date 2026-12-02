/** Bagian chess.js (vendor/chess-engines/chess.min.js, API 0.x) yang dipakai halaman Game Review. */
export interface JsMove {
  color: "w" | "b";
  from: string;
  to: string;
  flags: string;
  piece: string;
  san: string;
  captured?: string;
  promotion?: string;
}

export interface JsPiece {
  type: string;
  color: "w" | "b";
}

export interface ChessJs {
  load(fen: string): boolean;
  load_pgn(pgn: string, opts?: { sloppy?: boolean }): boolean;
  header(): Record<string, string>;
  history(): string[];
  history(opts: { verbose: true }): JsMove[];
  moves(opts: { square?: string; verbose: true }): JsMove[];
  move(m: string | { from: string; to: string; promotion?: string }, opts?: { sloppy?: boolean }): JsMove | null;
  undo(): JsMove | null;
  in_draw(): boolean;
  in_threefold_repetition(): boolean;
  fen(): string;
  turn(): "w" | "b";
  get(sq: string): JsPiece | null;
  board(): Array<Array<JsPiece | null>>;
  reset(): void;
  game_over(): boolean;
  in_check(): boolean;
  in_checkmate(): boolean;
  in_stalemate(): boolean;
  insufficient_material(): boolean;
}

export type ChessCtor = new (fen?: string) => ChessJs;

export function getChessCtor(): ChessCtor {
  const c = (window as unknown as { Chess?: ChessCtor }).Chess;
  if (!c) throw new Error("chess.js belum dimuat (pakai useRuntime([\"chessJs\"])).");
  return c;
}
