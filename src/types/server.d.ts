// Tipe global untuk kode server (tanpa import, supaya aman dihapus oleh `stripTypeScriptTypes`).
// Express tidak dipasang saat tipe diperiksa, jadi bentuk minimal yang dipakai kode ini dideklarasikan di sini.
// Bila `@types/express` ditambahkan nanti, ganti SrvReq/SrvRes dengan `import("express").Request/Response`.

/** Baris pengguna hasil `PUBLIC_FIELDS` di server/lib/users-repo.ts (+ `passHash`/`revoked` pada query tertentu). */
interface SrvUser {
  id: number;
  username: string;
  levelChosen: string | null;
  profilePhoto: string | null;
  eloBullet: number;
  eloBlitz: number;
  eloRapid: number;
  gameCountBullet: number;
  gameCountBlitz: number;
  gameCountRapid: number;
  wins: number;
  losses: number;
  draws: number;
  puzzleRating: number;
  puzzleSolved: number;
  puzzleFailed: number;
  isAdminUnlocked: boolean;
  eloProtected: boolean;
  customOpponent: any;
  botAvatarOverrides: any;
  isGuest: boolean;
  country: string | null;
  createdAt: Date | string;
  passHash?: string;
  revoked?: boolean;
  [extra: string]: any;
}

interface SrvReq {
  body: any;
  params: Record<string, string>;
  query: Record<string, any>;
  headers: Record<string, string | undefined>;
  method: string;
  url: string;
  ip?: string;
  socket: { remoteAddress?: string };
  /** Diisi middleware `authRequired`. */
  user: SrvUser;
  authToken?: string;
  [extra: string]: any;
}

interface SrvRes {
  status(code: number): SrvRes;
  json(body: unknown): SrvRes;
  setHeader(name: string, value: string | number | string[]): SrvRes;
  end(body?: string): void;
  [extra: string]: any;
}

/** Galat yang dilempar pg / pustaka JWT / kode sendiri; hanya anggota yang dibaca kode ini. */
interface SrvError extends Error {
  code?: string;
  status?: number;
}

/** Lawan kustom yang disimpan pengguna (kolom custom_opponent, JSON). */
interface SrvCustomOpponent {
  name: string;
  elo?: number;
  title?: string;
  avatar?: string;
  country?: string;
}

/** Id baris DB: angka dari pg, atau teks bila datang dari URL/body. */
type SrvId = number | string;

type SrvNext = (err?: unknown) => void;
