import type { Result } from "./play-game";

/** Riwayat permainan /play di localStorage (`chessbot_saved_games`), maksimal 50 per pengguna. */
export const SAVED_GAMES_KEY = "chessbot_saved_games";
export const SAVED_GAMES_MAX = 50;

export interface SavedGame {
  id: string;
  userId: number | string | null;
  username: string;
  playerColor: "w" | "b";
  opponentName: string;
  opponentElo: number | null;
  eloBefore?: number | null;
  eloAfter?: number | null;
  eloChange?: number | null;
  timeControlCategory: string | null;
  result: Result;
  sanHistory: string[];
  plySnapshots: string[];
  lastMoveSquaresPerPly: Array<{ from: number; to: number }>;
  pgn: string;
  startedAt: number | null;
  endedAt: number;
}

export interface SavedGameOwner {
  id?: number | string;
  username?: string;
  isGuest?: boolean;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readAllSavedGames(storage: StorageLike | null = defaultStorage()): SavedGame[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SAVED_GAMES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function belongsTo(entry: Partial<SavedGame> | null | undefined, user: SavedGameOwner | null | undefined): boolean {
  if (!entry || !user) return false;
  if (entry.userId !== undefined && entry.userId !== null) return String(entry.userId) === String(user.id);
  return !!entry.username && entry.username === user.username;
}

export function loadSavedGames(user: SavedGameOwner | null, storage?: StorageLike | null): SavedGame[] {
  if (!user) return [];
  return readAllSavedGames(storage).filter((g) => belongsTo(g, user));
}

/** Tambah di urutan terbaru; potong sisa lama milik pemilik yang sama. Akun tamu tidak disimpan. */
export function saveGame(entry: Omit<SavedGame, "id">, owner: SavedGameOwner | null, storage: StorageLike | null = defaultStorage()): SavedGame | null {
  if (!owner || owner.isGuest || !storage) return null;
  const saved: SavedGame = { id: "g" + Date.now() + "_" + Math.random().toString(36).slice(2, 8), ...entry };
  const all = readAllSavedGames(storage);
  all.unshift(saved);
  let mine = 0;
  const trimmed = all.filter((g) => {
    if (!belongsTo(g, owner)) return true;
    mine++;
    return mine <= SAVED_GAMES_MAX;
  });
  try {
    storage.setItem(SAVED_GAMES_KEY, JSON.stringify(trimmed));
  } catch (e) {
    console.error("Gagal menyimpan permainan (localStorage penuh atau tidak tersedia):", e);
  }
  return saved;
}

export function isReplayable(g: Partial<SavedGame> | null | undefined): g is SavedGame {
  return !!g && Array.isArray(g.plySnapshots) && g.plySnapshots.length > 0 && g.plySnapshots.every((f) => typeof f === "string" && f.indexOf("/") !== -1);
}

export function resultLabel(result: string): string {
  return result === "win" ? "Menang" : result === "loss" ? "Kalah" : "Remis";
}

export function formatEloChange(v: number | null | undefined): string {
  const n = Number(v);
  if (v == null || !isFinite(n)) return "";
  return n > 0 ? "+" + n : n < 0 ? String(n) : "±0";
}

/** Papan 64 kotak (indeks 0 = a8) dari FEN. */
export function boardFromFen(fen: string): Array<{ type: string; color: "w" | "b" } | null> {
  const board: Array<{ type: string; color: "w" | "b" } | null> = new Array(64).fill(null);
  const rows = fen.split(" ")[0].split("/");
  for (let r = 0; r < 8; r++) {
    let file = 0;
    for (const ch of rows[r] || "") {
      if (/[1-8]/.test(ch)) file += parseInt(ch, 10);
      else {
        board[r * 8 + file] = { type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? "w" : "b" };
        file++;
      }
    }
  }
  return board;
}
