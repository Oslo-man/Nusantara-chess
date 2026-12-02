import type { Translate } from "./i18n";

export type ThemeCatalog = Record<string, Record<string, string>>;

const CATEGORIES: Array<[string, string[]]> = [
  ["catGamePhases", ["opening", "middlegame", "endgame", "rookEndgame", "bishopEndgame", "pawnEndgame", "knightEndgame", "queenEndgame"]],
  ["catCommontemas", ["fork", "kingsideAttack", "sacrifice", "pin", "advancedPawn", "defensiveMove", "discoveredAttack", "deflection", "quietMove", "hangingPiece", "attraction", "exposedKing", "skewer", "discoveredCheck"]],
  ["catRaretemas", ["queensideAttack", "clearance", "intermezzo", "trappedPiece", "zugzwang", "attackingF2F7", "capturingDefender", "doubleCheck", "interference", "xRayAttack"]],
  ["catCheckmateGoals", ["mate", "mateIn1", "mateIn2", "mateIn3", "mateIn4", "mateIn5"]],
  ["catCheckmatePatterns", ["backRankMate", "rookBishopMate", "rookKnightMate", "smotheredMate", "queenRookMate", "doubleBishopMate", "doubleRookMate", "queenMate", "queenBishopMate"]],
  ["catSpecialMoves", ["enPassant", "promotion", "underPromotion"]],
  ["catLength", ["oneMove", "short", "long", "veryLong"]],
  ["catYouthTraining", ["stufe1", "stufe2", "stufe3", "stufe4", "stufe5"]]
];

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Katalog tema per kategori, sudah diterjemahkan. Urutan kategori & tema sama dengan versi lama. */
export function getPuzzleThemes(t: Translate): ThemeCatalog {
  const out: ThemeCatalog = {};
  for (const [catKey, keys] of CATEGORIES) {
    const group: Record<string, string> = {};
    for (const k of keys) group[k] = t("theme" + cap(k));
    out[t(catKey)] = group;
  }
  return out;
}

export const THEME_MAPPINGS: Record<string, string[]> = {
  rookKnightMate: ["anastasiaMate", "arabianMate", "cornerMate", "hookMate", "vukovicMate"],
  rookBishopMate: ["morphysMate", "operaMate", "pillsburysMate"],
  queenRookMate: ["triangleMate", "killBoxMate"],
  queenBishopMate: ["balestraMate"],
  doubleBishopMate: ["bodenMate", "doubleBishopMate"],
  doubleRookMate: ["blindSwineMate"],
  queenMate: ["dovetailMate"],
  backRankMate: ["backRankMate"],
  smotheredMate: ["smotheredMate"]
};

export const REVERSE_MATE_MAPPINGS: Record<string, string> = {};
for (const [consolidated, subs] of Object.entries(THEME_MAPPINGS)) {
  for (const sub of subs) REVERSE_MATE_MAPPINGS[sub.toLowerCase()] = consolidated;
}

/** Rentang rating tiap "level latihan" (stufe). */
export const STUFEN_RATINGS: Record<string, [number, number]> = {
  stufe1: [400, 900],
  stufe2: [900, 1400],
  stufe3: [1400, 1900],
  stufe4: [1900, 2400],
  stufe5: [2400, 2900]
};

function findLabel(catalog: ThemeCatalog, key: string, skipCategory?: string): string | null {
  for (const [category, themes] of Object.entries(catalog)) {
    if (category === skipCategory) continue;
    if (themes[key]) return themes[key];
  }
  return null;
}

/** Nama tema yang dibaca manusia untuk daftar ringkasan hasil ("a, b, c" atau "-"). */
export function formatThemes(themesStr: string, t: Translate): string {
  const catalog = getPuzzleThemes(t);
  const names: string[] = [];
  const added = new Set<string>();
  for (const theme of (themesStr || "").split(" ")) {
    const consolidated = REVERSE_MATE_MAPPINGS[theme.toLowerCase()];
    if (consolidated) {
      if (added.has(consolidated)) continue;
      const label = findLabel(catalog, consolidated);
      if (label) {
        names.push(label);
        added.add(consolidated);
      }
      continue;
    }
    const label = findLabel(catalog, theme);
    if (label) names.push(label);
  }
  return names.length > 0 ? names.join(", ") : "-";
}

const HINT_EXCLUDED = ["opening", "middlegame", "endgame", "oneMove", "short", "long", "veryLong"];
const MATE_IN_X = ["mateIn1", "mateIn2", "mateIn3", "mateIn4", "mateIn5"];

/** Isi overlay petunjuk tema (tanpa fase permainan & panjang; ditambah jumlah langkah bila bukan "mat dalam N"). */
export function hintThemeNames(themesStr: string, totalMoves: number, t: Translate): string[] {
  const catalog = getPuzzleThemes(t);
  const list = (themesStr || "").split(" ");
  const exclude = new Set(HINT_EXCLUDED);
  const hasMateInX = list.some((x) => MATE_IN_X.includes(x));
  if (hasMateInX) exclude.add("mate");
  const names: string[] = [];
  const added = new Set<string>();
  for (const theme of list) {
    if (exclude.has(theme)) continue;
    const consolidated = REVERSE_MATE_MAPPINGS[theme.toLowerCase()];
    if (consolidated) {
      if (added.has(consolidated)) continue;
      const label = findLabel(catalog, consolidated);
      if (label) {
        names.push(label);
        added.add(consolidated);
      }
      continue;
    }
    const label = findLabel(catalog, theme, t("catGamePhases"));
    if (label) names.push(label);
  }
  if (!hasMateInX) {
    const playerMoves = Math.ceil((totalMoves - 1) / 2);
    names.push(playerMoves + " " + (playerMoves === 1 ? t("movesSingular") : t("movesPlural")));
  }
  if (names.length === 0) names.push(t("noThemesAvailable"));
  return names;
}

/** Ringkasan pilihan tema untuk tombol dropdown filter. */
export function themeFilterLabel(checked: string[], totalCount: number, t: Translate): string {
  const count = checked.length;
  if (count === 0 || count === totalCount) return t("allThemes");
  if (count === 1) return findLabel(getPuzzleThemes(t), checked[0]) || "";
  const words = t("allThemes").split(" ");
  return count + " " + words[words.length - 1];
}
