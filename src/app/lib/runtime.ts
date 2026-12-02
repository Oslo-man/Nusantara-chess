import { useEffect, useState } from "react";
import { loadVendorScript } from "../legacy/loaders";
import { api, formatDateSafe } from "./api-client";
import { fileToResizedDataUrl } from "./image-resize";
import { buildPieceSet, preloadPieceSet } from "./piece-set";
import { language } from "../i18n/language";
import { setUser } from "../site-nav/store";
// Dua berkas ini sumbernya bersama dengan server (CommonJS/UMD), jadi diimpor lewat interop CJS esbuild
// dan diberi tipe di sini.
import * as chessRulesModule from "../../../shared/chess-rules";
import * as countriesModule from "../../../shared/countries";
import type { NextPuzzleFilters, PuzzleMoveResponse, PuzzleSessionResponse } from "./puzzles/types";
import type { SsrLessonCategory, SsrLessonSummary } from "../ssr/types";

/**
 * Pintu masuk bertipe ke modul bersama aplikasi (API, bahasa, negara, aturan catur, bidak,
 * pengubah ukuran gambar) dan ke dua skrip vendor yang memang global (chess.js, Stockfish).
 * Semuanya diimpor langsung; tidak ada lagi skrip yang diambil lewat fetch lalu dieksekusi.
 */

export interface NcUser {
  id?: number | string;
  username?: string;
  country?: string | null;
  isAdminUnlocked?: boolean;
  eloProtected?: boolean;
  /** JSON (string) profil lawan custom admin */
  customOpponent?: unknown;
  /** JSON (string) peta nama lawan -> foto */
  botAvatarOverrides?: unknown;
  isGuest?: boolean;
  profilePhoto?: string | null;
  levelChosen?: number | boolean;
  eloBullet?: number;
  eloBlitz?: number;
  eloRapid?: number;
  wins?: number;
  losses?: number;
  draws?: number;
  gameCountBullet?: number;
  gameCountBlitz?: number;
  gameCountRapid?: number;
  puzzleRating?: number;
  puzzleSolved?: number;
  puzzleFailed?: number;
  [key: string]: unknown;
}

export interface NcApiError extends Error {
  status?: number;
  networkError?: boolean;
  payload?: { code?: string; error?: string } | null;
}

export interface CountryInfo {
  code: string;
}

export interface LanguageInfo {
  SUPPORTED: Array<{ code: string; label: string }>;
  get(): string;
  set(code: string): void;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  rating: number;
  gamesPlayed: number | null;
}

export interface MyRank {
  outsideTop?: boolean;
  rank: number;
  username: string;
  rating: number;
}

export interface LeaderboardPayload {
  leaderboard: LeaderboardEntry[];
  myRank?: MyRank | null;
}

export interface PlayerSearchHit {
  username: string;
  eloBlitz: number;
}

export interface LibraryGame {
  id?: number | null;
  opponentName: string;
  opponentElo: number;
  category: string;
  result: string;
  eloChange: number;
  playedAt: number;
}

export interface LibraryQuery {
  category: string;
  result: string;
  search: string;
  page: number;
  pageSize: number;
}

export interface LibraryPayload {
  games: LibraryGame[];
  page: number;
  totalPages: number;
}

export interface LessonDefinitions {
  categories: SsrLessonCategory[];
  lessons: SsrLessonSummary[];
}

export interface ProfileUser {
  username: string;
  createdAt: number | string | null;
  country?: string | null;
  profilePhoto?: string | null;
  eloBullet: number;
  eloBlitz: number;
  eloRapid: number;
  puzzleRating: number;
  wins: number;
  draws: number;
  losses: number;
  puzzleSolved: number;
}

export interface RatingPoint {
  rating: number;
  recordedAt: number | string;
}

export interface PublicProfilePayload {
  user: ProfileUser;
  recentGames: LibraryGame[];
  totalGames?: number;
}

export interface PublicGamesPayload {
  games: LibraryGame[];
  page: number;
  totalPages: number;
}

export interface LessonFull extends SsrLessonSummary {
  learn: string;
  fen: string;
  fenCaption?: string;
  correctSan: string;
  explanation: string;
  wrongFeedback?: Record<string, string>;
}

export interface ChessMove {
  from: number;
  to: number;
  promotion?: string;
  enPassant?: boolean;
  castle?: string;
  capture?: boolean;
}

export type GameOver = { over: false } | { over: true; reason: string; winner: "w" | "b" | null };

export interface ChessPiece {
  color: "w" | "b";
  type: string;
}

/** Bagian dari shared/chess-rules.js yang dipakai UI. */
export interface ChessGameLike {
  board: Array<ChessPiece | null>;
  turn: "w" | "b";
  clone(): ChessGameLike;
  applyMove(move: ChessMove): void;
  legalMovesFor(idx: number): ChessMove[];
  moveToSANFull(move: ChessMove, after: ChessGameLike): string;
  toFEN(): string;
  pieceAt(idx: number): ChessPiece | null;
  pseudoMovesFor(idx: number): ChessMove[];
  fullmoveNumber: number;
  inCheck(color: "w" | "b"): boolean;
  allLegalMoves(color: "w" | "b"): ChessMove[];
  gameOverReason(): GameOver;
  halfmoveClock: number;
}

export interface ChessGameStatic {
  fromFEN(fen: string): ChessGameLike;
}

export interface NusantaraApi {
  TOKEN_KEY: string;
  isLoggedIn(): boolean;
  me(): Promise<NcUser>;
  verifySession(): Promise<NcUser>;
  logout(): void;
  getLeaderboard(category: string, limit?: number): Promise<LeaderboardPayload>;
  getPublicLeaderboard(category: string, limit?: number): Promise<LeaderboardPayload>;
  searchPlayers(query: string, limit?: number): Promise<PlayerSearchHit[]>;
  getGameLibrary(query: LibraryQuery): Promise<LibraryPayload>;
  getLessonDefinitions(): Promise<LessonDefinitions>;
  getLessonProgress(): Promise<string[]>;
  markLessonCompleted(lessonId: string): Promise<unknown>;
  login(username: string, password: string): Promise<NcUser>;
  register(username: string, password: string, country: string): Promise<NcUser>;
  guestLogin(): Promise<NcUser>;
  updateProfile(patch: Record<string, unknown>): Promise<NcUser>;
  verifyLevelPassword(base: number, password: string): Promise<{ valid: boolean; reason?: string }>;
  getActivePractice(): Promise<{ match: unknown | null }>;
  startPractice(character: string, color: "w" | "b", startFen?: string | null, options?: { mode: string; level?: number }): Promise<{ match: { id: number | string } }>;
  submitPracticeMove(id: number | string, from: string, to: string, promotion: string | null, mover: "player" | "bot"): Promise<{ gameOver?: boolean; match: { result?: "win" | "draw" | "loss" } }>;
  getPracticeState(id: number | string): Promise<{ match: unknown }>;
  resignPractice(id: number | string): Promise<unknown>;
  getProfileSummary(): Promise<{ user: ProfileUser; recentGames: LibraryGame[] }>;
  getRatingHistory(category: string, limit?: number): Promise<Record<string, RatingPoint[]>>;
  getPublicProfile(username: string): Promise<PublicProfilePayload>;
  getPublicProfileGames(username: string, page?: number, pageSize?: number): Promise<PublicGamesPayload>;
  // /play: pertandingan melawan bot (hasil dipakai PlayGameController; bentuknya didefinisikan di sana)
  findMatch(category: string, custom?: { time: number; inc: number } | null): Promise<unknown>;
  getActiveMatch(): Promise<unknown>;
  getMatchState(matchId: number | string): Promise<unknown>;
  submitMove(matchId: number | string, from: string, to: string, promotion?: string | null): Promise<unknown>;
  resign(matchId: number | string): Promise<unknown>;
  claimTimeout(matchId: number | string): Promise<unknown>;
  abortMatch(matchId: number | string): Promise<unknown>;
  // Game Review
  analyzeGameReview(payload: unknown): Promise<unknown>;
  classifyMoveDetail(payload: unknown): Promise<{ cat: string; sacrifice?: boolean }>;
  getGameDetail(id: string): Promise<{ pgn?: string }>;
  getPublicGameDetail(id: string): Promise<{ pgn?: string }>;
  // Puzzle (validasi langkah di server)
  nextPuzzle(filters: NextPuzzleFilters): Promise<PuzzleSessionResponse>;
  dailyPuzzle(): Promise<PuzzleSessionResponse>;
  submitPuzzleMove(sessionId: string, from: string, to: string, promotion?: string | null): Promise<PuzzleMoveResponse>;
  puzzleHint(sessionId: string): Promise<{ fromSquare: string }>;
  // panel admin
  verifyAdminCode(code: string): Promise<{ valid?: boolean; user?: NcUser }>;
  setAdminElo(patch: { eloBullet: number; eloBlitz: number; eloRapid: number }): Promise<NcUser>;
  setAdminEloProtection(enabled: boolean): Promise<NcUser>;
  setAdminCustomOpponent(profile: { name: string; elo: number; title: string; country: string; avatarImage?: string }): Promise<NcUser>;
  clearAdminCustomOpponent(): Promise<NcUser>;
}

/** Mesin Stockfish lokal (vendor/chess-engines/stockfish-wrapper.js); bentuk yang dipakai /play. */
export interface StockfishLike {
  init(): Promise<void>;
  newGame(): void;
  setElo(elo: number): void;
  getBestMove(fen: string, ms: number): Promise<string>;
}

interface VendorGlobals {
  StockfishEngine?: new () => StockfishLike;
}

interface CountriesModule {
  COUNTRIES: CountryInfo[];
  DEFAULT_COUNTRY_CODE: string;
  flagEmojiForCountry(code: string | null | undefined): string;
  countryDisplayName(code: string | null | undefined, lang: string): string;
}

const countries = countriesModule as unknown as CountriesModule;

function vendorGlobals(): VendorGlobals {
  if (typeof window === "undefined") return {}; // SSR
  const w = window as unknown as { NusantaraChess?: VendorGlobals };
  return w.NusantaraChess || {};
}

export function getLanguage(): LanguageInfo {
  return language;
}

export function getCountries(): { list: CountryInfo[]; defaultCode: string } {
  return { list: countries.COUNTRIES || [], defaultCode: countries.DEFAULT_COUNTRY_CODE || "" };
}

export function resizeAvatar(file: File): Promise<string> {
  return fileToResizedDataUrl(file, { targetDimension: 256, maxDataUrlChars: 95000 });
}

export function announceUserUpdated(user: NcUser): void {
  setUser(user);
}

export function getStockfishClass(): new () => StockfishLike {
  const g = vendorGlobals().StockfishEngine;
  if (!g) throw new Error("StockfishEngine belum dimuat (pakai useRuntime([\"stockfish\"])).");
  return g;
}

/** Emoji bendera untuk kode negara; "" bila kode tidak dikenal. */
export function flagEmoji(code: string | null | undefined): string {
  return countries.flagEmojiForCountry(code);
}

export function countryOptionLabel(code: string): string {
  const flag = countries.flagEmojiForCountry(code);
  const name = countries.countryDisplayName(code, language.get());
  return (flag ? flag + " " : "") + name;
}

/** "🇮🇩 Indonesia" untuk kode negara, atau "" bila tidak dikenal. */
export function countryLabel(code: string | null | undefined): string {
  const flag = countries.flagEmojiForCountry(code);
  if (!flag) return "";
  return flag + " " + countries.countryDisplayName(code, language.get());
}

/** Tanggal+jam format id-ID. */
export function formatDate(value: number): string {
  return formatDateSafe(value);
}

export function getChessGame(): ChessGameStatic {
  const g = (chessRulesModule as unknown as { ChessGame?: ChessGameStatic }).ChessGame;
  if (!g) throw new Error("ChessGame tidak tersedia dari shared/chess-rules.");
  return g;
}

let pieceSvg: Record<string, string> | null = null;
export function getPieceSvg(): Record<string, string> {
  if (!pieceSvg) {
    pieceSvg = buildPieceSet("lower");
    if (typeof window !== "undefined") preloadPieceSet();
  }
  return pieceSvg;
}

export function getApi(): NusantaraApi {
  return api as unknown as NusantaraApi;
}

const VENDOR = {
  chessJs: { src: "/vendor/chess-engines/chess.min.js", present: () => typeof (window as unknown as { Chess?: unknown }).Chess === "function" },
  stockfish: { src: "/vendor/chess-engines/stockfish-wrapper.js", present: () => typeof vendorGlobals().StockfishEngine === "function" },
} as const;

export type VendorScript = keyof typeof VENDOR;

function allPresent(names: VendorScript[]): boolean {
  return typeof window !== "undefined" && names.every((n) => VENDOR[n].present());
}

/** App memberi sinyal ini setelah hidrasi pertama; sebelum itu render awal harus sama dengan hasil SSR. */
function appHydrated(): boolean {
  return typeof window !== "undefined" && !!(window as unknown as { NusantaraChess?: { hydrated?: boolean } }).NusantaraChess?.hydrated;
}

/**
 * Memuat skrip vendor global yang dibutuhkan halaman ini (chess.js, Stockfish). Mengembalikan
 * `true` setelah semuanya siap (tanpa argumen: setelah mount). Render pertama saat hidrasi selalu
 * `false`, sama dengan hasil SSR, supaya markup cocok; navigasi berikutnya langsung `true`.
 */
export function useRuntime(names: VendorScript[] = []): boolean {
  const [ready, setReady] = useState(() => appHydrated() && allPresent(names));
  const key = names.join(",");
  useEffect(() => {
    if (allPresent(names)) {
      setReady(true);
      return;
    }
    let alive = true;
    names
      .reduce<Promise<void>>(
        (prev, n) => prev.then(() => (VENDOR[n].present() ? undefined : loadVendorScript(VENDOR[n].src))),
        Promise.resolve()
      )
      .then(() => {
        if (alive) setReady(true);
      })
      .catch((err: unknown) => console.error("[runtime] gagal memuat skrip vendor:", err));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `names` dibaca lewat `key`
  }, [key]);
  return ready;
}
