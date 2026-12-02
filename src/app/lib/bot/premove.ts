import type { ChessPiece } from "../runtime";

/**
 * Target premove (pseudo-legal): dihitung tanpa memeriksa skak/bidak lawan menyerang, karena langkah
 * baru dicek saat giliran pemain tiba. Bidak sendiri (selain raja) boleh jadi target; raja sendiri tidak.
 * Koordinat absolut: indeks 0 = a8 ... 63 = h1 (baris 0 = rank 8).
 */
type Board = ReadonlyArray<ChessPiece | null>;

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const inBoard = (f: number, r: number) => f >= 0 && f <= 7 && r >= 0 && r <= 7;
const at = (b: Board, f: number, r: number) => (inBoard(f, r) ? b[r * 8 + f] : null);

export function premoveTargets(board: Board, from: number): number[] {
  const piece = board[from];
  if (!piece) return [];
  const f0 = from % 8;
  const r0 = Math.floor(from / 8);
  const color = piece.color;
  const out: number[] = [];

  // Kotak yang boleh jadi target untuk langkah satu-kotak (kuda/raja/diagonal pion).
  const stepOk = (f: number, r: number) => {
    const occ = at(board, f, r);
    return !occ || occ.color !== color || occ.type !== "k";
  };
  const slide = (dirs: number[][]) => {
    for (const [df, dr] of dirs) {
      let f = f0 + df;
      let r = r0 + dr;
      while (inBoard(f, r)) {
        const occ = at(board, f, r);
        if (occ && occ.color === color) {
          if (occ.type !== "k") out.push(r * 8 + f);
          break;
        }
        out.push(r * 8 + f);
        if (occ) break;
        f += df;
        r += dr;
      }
    }
  };

  switch (piece.type) {
    case "n":
      for (const [df, dr] of KNIGHT) if (inBoard(f0 + df, r0 + dr) && stepOk(f0 + df, r0 + dr)) out.push((r0 + dr) * 8 + f0 + df);
      break;
    case "k": {
      for (const [df, dr] of KING) if (inBoard(f0 + df, r0 + dr) && stepOk(f0 + df, r0 + dr)) out.push((r0 + dr) * 8 + f0 + df);
      const home = color === "w" ? 7 : 0;
      if (r0 === home && f0 === 4) {
        const rk = at(board, 7, home);
        if (rk && rk.type === "r" && rk.color === color && !at(board, 5, home) && !at(board, 6, home)) out.push(home * 8 + 6);
        const rq = at(board, 0, home);
        if (rq && rq.type === "r" && rq.color === color && !at(board, 1, home) && !at(board, 2, home) && !at(board, 3, home)) out.push(home * 8 + 2);
      }
      break;
    }
    case "b":
      slide(DIAG);
      break;
    case "r":
      slide(ORTHO);
      break;
    case "q":
      slide(DIAG.concat(ORTHO));
      break;
    case "p": {
      const fwd = color === "w" ? -1 : 1;
      const startRow = color === "w" ? 6 : 1;
      const one = r0 + fwd;
      if (inBoard(f0, one) && !at(board, f0, one)) {
        out.push(one * 8 + f0);
        const two = r0 + 2 * fwd;
        if (r0 === startRow && inBoard(f0, two) && !at(board, f0, two)) out.push(two * 8 + f0);
      }
      for (const df of [-1, 1]) if (inBoard(f0 + df, one) && stepOk(f0 + df, one)) out.push(one * 8 + f0 + df);
      break;
    }
  }
  return out;
}
