import type { ChessGameLike } from "../runtime";
import type { GameResult, PlayedMove, Side } from "./bot-game";

/** Teks langkah ala papan lama: "1. e4 e5 2. Nf3 " (nomor naik tiap langkah putih, mulai dari 1). */
export function moveText(moves: ReadonlyArray<PlayedMove>, positions: ReadonlyArray<ChessGameLike>): string {
  let text = "";
  let number = 1;
  moves.forEach((m, i) => {
    if (positions[i].turn === "w") {
      text += number + ". ";
      number++;
    }
    text += m.san + " ";
  });
  return text;
}

interface PgnInput {
  moves: ReadonlyArray<PlayedMove>;
  positions: ReadonlyArray<ChessGameLike>;
  playerColor: Side;
  result: GameResult | null;
  /** hanya untuk permainan dari posisi kustom */
  startFen: string | null;
  username: string | null;
  /** nama lawan tanpa Elo, mis. "Udin" */
  botName: string;
  date: Date;
}

/** PGN untuk Ulasan Permainan; string kosong bila belum ada langkah. */
export function buildGamePgn(i: PgnInput): string {
  const moves = moveText(i.moves, i.positions).replace(/\s+/g, " ").trim();
  if (!moves) return "";
  const me = i.username || "Anda";
  const white = i.playerColor === "w";
  let resultTag = "*";
  if (i.result === "draw") resultTag = "1/2-1/2";
  else if (i.result === "win") resultTag = white ? "1-0" : "0-1";
  else if (i.result === "loss") resultTag = white ? "0-1" : "1-0";
  const dateStr = i.date.toISOString().slice(0, 10).replace(/-/g, ".");
  let pgn =
    '[Event "NusantaraChess"]\n[Site "NusantaraChess"]\n[Date "' + dateStr + '"]\n' +
    '[White "' + (white ? me : i.botName) + '"]\n[Black "' + (white ? i.botName : me) + '"]\n' +
    '[Result "' + resultTag + '"]\n';
  if (i.startFen) pgn += '[SetUp "1"]\n[FEN "' + i.startFen + '"]\n';
  return pgn + "\n" + moves + " " + resultTag;
}
