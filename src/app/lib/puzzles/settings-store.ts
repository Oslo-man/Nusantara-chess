/** Pengaturan sesi puzzle: model formulir, penyimpanan lokal, dan skor tertinggi. Murni (tanpa DOM). */
import { STUFEN_RATINGS } from "./themes";

export const SETTINGS_KEY = "kustompuzzle_settings_v1";
export const HIGHSCORE_KEY = "kustompuzzle_highscores_v2";
const HIGHSCORE_MAX_COMBOS = 100;

/** Isi formulir pengaturan (nilai select tetap string, seperti di markup lama; "custom" memakai kolom *Custom). */
export interface SetupForm {
  timeLimit: string;
  timeLimitCustom: number;
  startRating: string;
  startRatingCustom: number;
  maxErrors: string;
  maxErrorsCustom: number;
  ratingIncrease: string;
  ratingIncreaseCustom: number;
  soundMoves: boolean;
  soundEffects: boolean;
  themeFilter: string[];
  themeMatchAll: boolean;
  bonusTime: string;
  bonusTimeCustom: number;
  errorBehavior: "retry" | "next";
  /** nama kunci "tipstemas" dipertahankan agar data tersimpan lama tetap terbaca */
  tipstemas: boolean;
  tipsPiece: boolean;
  colorChoice: "mixed" | "white" | "black" | "random";
  showRating: "1" | "0";
  pieceCountMin: number;
  pieceCountMax: number;
}

export const DEFAULT_FORM: SetupForm = {
  timeLimit: "300",
  timeLimitCustom: 5,
  startRating: "1400",
  startRatingCustom: 1400,
  maxErrors: "3",
  maxErrorsCustom: 3,
  ratingIncrease: "15",
  ratingIncreaseCustom: 15,
  soundMoves: true,
  soundEffects: true,
  themeFilter: [],
  themeMatchAll: false,
  bonusTime: "0",
  bonusTimeCustom: 0,
  errorBehavior: "retry",
  tipstemas: true,
  tipsPiece: true,
  colorChoice: "mixed",
  showRating: "1",
  pieceCountMin: 3,
  pieceCountMax: 32
};

/** Pengaturan efektif yang dipakai satu sesi permainan. */
export interface GameSettings {
  timeLimit: number;
  maxErrors: number;
  startRating: number;
  ratingIncrease: number;
  currentRating: number;
  soundMoves: boolean;
  soundEffects: boolean;
  themeFilter: string[];
  themeMatchAll: boolean;
  animationDuration: number;
  bonusTime: number;
  errorBehavior: "retry" | "next";
  tipstemas: boolean;
  tipsPiece: boolean;
  colorChoice: "mixed" | "white" | "black" | "random";
  /** warna acak yang sudah diundi untuk sesi ini (colorChoice "random") */
  randomColor: "white" | "black" | null;
  showRating: boolean;
  pieceCountMin: number;
  pieceCountMax: number;
}

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const int = (v: string | number, fallback: number): number => {
  const n = typeof v === "number" ? Math.trunc(v) : parseInt(v, 10);
  return Number.isFinite(n) && n !== 0 ? n : fallback;
};
const intZeroOk = (v: string | number): number => {
  const n = typeof v === "number" ? Math.trunc(v) : parseInt(v, 10);
  return Number.isFinite(n) ? n : 0;
};

export function highestStufe(themes: string[]): string | null {
  const levels = themes.filter((t) => t.startsWith("stufe")).sort();
  return levels.length > 0 ? levels[levels.length - 1] : null;
}

/** Lama animasi langkah lawan: ikut level latihan, lalu mode tanpa batas waktu, selain itu cepat. */
export function getAnimationDuration(timeLimit: number, themeFilter: string[]): number {
  const level = highestStufe(themeFilter);
  if (level) {
    switch (level) {
      case "stufe1": return 500;
      case "stufe2": return 400;
      case "stufe3": return 350;
      case "stufe4": return 250;
      case "stufe5": return 100;
      default: return 300;
    }
  }
  return timeLimit === 0 ? 300 : 100;
}

/** Ubah isi formulir menjadi pengaturan sesi (batas nilai kustom sama dengan versi lama). */
export function resolveSettings(f: SetupForm, random: () => number = Math.random): GameSettings {
  const timeLimit = f.timeLimit === "custom" ? clamp(int(f.timeLimitCustom, 5), 1, 999) * 60 : intZeroOk(f.timeLimit);
  const maxErrors = f.maxErrors === "custom" ? clamp(int(f.maxErrorsCustom, 3), 1, 99) : intZeroOk(f.maxErrors);
  const startRating = f.startRating === "custom" ? clamp(int(f.startRatingCustom, 1400), 0, 3200) : intZeroOk(f.startRating);
  const ratingIncrease = f.ratingIncrease === "custom" ? clamp(int(f.ratingIncreaseCustom, 15), 0, 1000) : intZeroOk(f.ratingIncrease);
  const bonusTime = f.bonusTime === "custom" ? clamp(intZeroOk(f.bonusTimeCustom), 0, 60) : intZeroOk(f.bonusTime);
  let currentRating = startRating;
  const level = highestStufe(f.themeFilter);
  if (level) currentRating = STUFEN_RATINGS[level][0];
  return {
    timeLimit,
    maxErrors,
    startRating,
    ratingIncrease,
    currentRating,
    soundMoves: f.soundMoves,
    soundEffects: f.soundEffects,
    themeFilter: [...f.themeFilter],
    themeMatchAll: f.themeMatchAll,
    animationDuration: getAnimationDuration(timeLimit, f.themeFilter),
    bonusTime,
    errorBehavior: f.errorBehavior,
    tipstemas: f.tipstemas,
    tipsPiece: f.tipsPiece,
    colorChoice: f.colorChoice,
    randomColor: f.colorChoice === "random" ? (random() < 0.5 ? "white" : "black") : null,
    showRating: f.showRating === "1",
    pieceCountMin: f.pieceCountMin,
    pieceCountMax: f.pieceCountMax
  };
}

/** Pengaturan puzzle harian: tanpa batas waktu/kesalahan; hanya suara, petunjuk, dan tampilan rating dari formulir. */
export function dailySettings(f: SetupForm, rating: number): GameSettings {
  return {
    timeLimit: 0,
    maxErrors: 0,
    startRating: rating,
    ratingIncrease: 0,
    currentRating: rating,
    soundMoves: f.soundMoves,
    soundEffects: f.soundEffects,
    themeFilter: [],
    themeMatchAll: false,
    animationDuration: getAnimationDuration(0, []),
    bonusTime: 0,
    errorBehavior: "retry",
    tipstemas: f.tipstemas,
    tipsPiece: f.tipsPiece,
    colorChoice: "mixed",
    randomColor: null,
    showRating: f.showRating === "1",
    pieceCountMin: 3,
    pieceCountMax: 32
  };
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Baca formulir tersimpan; field yang hilang/ganjil memakai bawaan. */
export function loadForm(storage: StorageLike | null = defaultStorage()): SetupForm {
  const form: SetupForm = { ...DEFAULT_FORM, themeFilter: [] };
  if (!storage) return form;
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return form;
    const d = JSON.parse(raw) as Record<string, unknown>;
    const str = (k: string): string | undefined => (typeof d[k] === "string" || typeof d[k] === "number" ? String(d[k]) : undefined);
    const num = (k: string): number | undefined => (typeof d[k] === "number" && Number.isFinite(d[k] as number) ? (d[k] as number) : undefined);
    const bool = (k: string): boolean | undefined => (typeof d[k] === "boolean" ? (d[k] as boolean) : undefined);
    const selects: Array<[keyof SetupForm, keyof SetupForm]> = [
      ["timeLimit", "timeLimitCustom"],
      ["startRating", "startRatingCustom"],
      ["maxErrors", "maxErrorsCustom"],
      ["ratingIncrease", "ratingIncreaseCustom"],
      ["bonusTime", "bonusTimeCustom"]
    ];
    const target = form as unknown as Record<string, unknown>;
    for (const [sel, cus] of selects) {
      const v = str(sel);
      if (v !== undefined) target[sel] = v;
      const c = num(cus);
      if (c !== undefined) target[cus] = c;
    }
    const eb = str("errorBehavior");
    if (eb === "retry" || eb === "next") form.errorBehavior = eb;
    const cc = str("colorChoice");
    if (cc === "mixed" || cc === "white" || cc === "black" || cc === "random") form.colorChoice = cc;
    const sr = str("showRating");
    if (sr === "1" || sr === "0") form.showRating = sr;
    for (const k of ["soundMoves", "soundEffects", "tipstemas", "tipsPiece", "themeMatchAll"] as const) {
      const b = bool(k);
      if (b !== undefined) form[k] = b;
    }
    if (Array.isArray(d.themeFilter) && d.themeFilter.length > 0) form.themeFilter = d.themeFilter.filter((x): x is string => typeof x === "string");
    const mn = num("pieceCountMin");
    const mx = num("pieceCountMax");
    if (mn !== undefined) form.pieceCountMin = clamp(mn, 3, 32);
    if (mx !== undefined) form.pieceCountMax = clamp(mx, 3, 32);
  } catch {
    /* data rusak: pakai bawaan */
  }
  return form;
}

export function saveForm(form: SetupForm, storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(form));
  } catch {
    /* penyimpanan penuh/dimatikan */
  }
}

export function clearForm(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(SETTINGS_KEY);
  } catch {
    /* diabaikan */
  }
}

// ---- skor tertinggi per kombinasi pengaturan ----

export interface HighscoreEntry {
  solved: number;
  maxRating: number;
  errors: number;
  date: string;
  lastPlayed: string;
}

export interface HighscoreResult {
  existing: HighscoreEntry | null;
  isNewHighscore: boolean;
}

export function highscoreKey(s: Pick<GameSettings, "timeLimit" | "startRating" | "ratingIncrease" | "maxErrors">): string {
  return [s.timeLimit, s.startRating, s.ratingIncrease, s.maxErrors].join("|");
}

function readStore(storage: StorageLike | null): Record<string, HighscoreEntry> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(HIGHSCORE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, HighscoreEntry>) : {};
  } catch {
    return {};
  }
}

function writeStore(storage: StorageLike | null, store: Record<string, HighscoreEntry>): void {
  if (!storage) return;
  try {
    const keys = Object.keys(store);
    if (keys.length > HIGHSCORE_MAX_COMBOS) {
      const sorted = keys.sort((a, b) => (store[a].lastPlayed || "2000-01-01").localeCompare(store[b].lastPlayed || "2000-01-01"));
      sorted.slice(0, keys.length - HIGHSCORE_MAX_COMBOS).forEach((k) => delete store[k]);
    }
    storage.setItem(HIGHSCORE_KEY, JSON.stringify(store));
  } catch {
    /* diabaikan */
  }
}

/** Catat hasil sesi dan kembalikan skor lama + apakah ini rekor baru (lebih banyak soal, seri → rating lebih tinggi). */
export function saveAndCompareHighscore(
  settings: Pick<GameSettings, "timeLimit" | "startRating" | "ratingIncrease" | "maxErrors" | "currentRating">,
  solved: number,
  errors: number,
  storage: StorageLike | null = defaultStorage(),
  now: () => Date = () => new Date()
): HighscoreResult {
  const store = readStore(storage);
  const key = highscoreKey(settings);
  const maxRating = Math.round(settings.currentRating);
  const existing = store[key] || null;
  const isNew = !existing || solved > existing.solved || (solved === existing.solved && maxRating > existing.maxRating);
  const stamp = now().toISOString();
  if (isNew) store[key] = { solved, maxRating, errors, date: stamp, lastPlayed: stamp };
  else store[key].lastPlayed = stamp;
  writeStore(storage, store);
  return { existing, isNewHighscore: isNew };
}
