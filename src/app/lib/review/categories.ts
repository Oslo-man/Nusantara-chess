/** Kategori penilaian langkah (label, ikon, warna) dan konstanta tampilan Game Review. */
export type Cat = "brilliant" | "great" | "best" | "excellent" | "good" | "book" | "inaccuracy" | "mistake" | "miss" | "blunder" | "forced";

export interface CatMeta {
  label: string;
  icon: string;
  img: string;
  color: string;
  group: "good" | "bad";
}

export const CATS: Record<Cat, CatMeta> = {
  brilliant: { label: "Brilian", icon: "!!", img: "images/brilliant.svg", color: "#148484", group: "good" },
  great: { label: "Bagus", icon: "!", img: "images/great.svg", color: "#327ab6", group: "good" },
  best: { label: "Terbaik", icon: "★", img: "images/best.svg", color: "#468446", group: "good" },
  excellent: { label: "Sangat Baik", icon: "✓", img: "images/excellent.svg", color: "#608033", group: "good" },
  good: { label: "Baik", icon: "○", img: "images/good.svg", color: "#727932", group: "good" },
  book: { label: "Buku", icon: "▦", img: "images/book.svg", color: "#9a6b34", group: "good" },
  inaccuracy: { label: "Tidak Akurat", icon: "?!", img: "images/inaccuracy.svg", color: "#86732c", group: "bad" },
  mistake: { label: "Kesalahan", icon: "?", img: "images/mistake.svg", color: "#a5662c", group: "bad" },
  miss: { label: "Terlewat", icon: "✗", img: "images/miss.svg", color: "#c0563f", group: "bad" },
  blunder: { label: "Blunder", icon: "??", img: "images/blunder.svg", color: "#cd4848", group: "bad" },
  forced: { label: "Terpaksa", icon: "→", img: "images/forced.svg", color: "#7c7a77", group: "good" }
};

/** Warna sorotan kotak langkah terakhir per kategori. */
export const HL: Record<string, string> = {
  brilliant: "#26c2a3", great: "#749bbf", best: "#81b64c", excellent: "#81b64c", good: "#95b776", book: "#d5a47d",
  inaccuracy: "#f7c631", mistake: "#ffa459", miss: "#ff7769", blunder: "#fa412d", forced: "#a3a2a0"
};

const GOOD_ORDER: Cat[] = ["brilliant", "great", "best", "excellent", "good", "book"];
const BAD_ORDER: Cat[] = ["inaccuracy", "mistake", "miss", "blunder"];
export const ALL_ORDER: Cat[] = GOOD_ORDER.concat(BAD_ORDER);
export const PHASE_LABEL: Record<string, string> = { opening: "Pembukaan", middlegame: "Permainan Tengah", endgame: "Permainan Akhir" };
export const PHASE_ORDER = ["opening", "middlegame", "endgame"] as const;
export const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

export const winPct = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-10000, Math.min(10000, cp)))) - 1);
export const accColorOf = (v: number) => (v >= 90 ? "#5fb35f" : v >= 80 ? "#8ab84a" : v >= 70 ? "#e0c04a" : v >= 55 ? "#e08a3c" : "#d24a4a");
export const topElo = (v: number | null | undefined) => (v == null ? "—" : v > 3000 ? "3000+" : String(v));

/** Laporan dari server (`analyzeGameReview`). */
export interface ReviewDatum {
  cat: Cat;
  sacrifice?: boolean;
  moverWhite: boolean;
}

export interface PhaseInfo {
  accuracy: number | null;
  grade: Cat | null;
}

export interface ReviewReport {
  reviewData: ReviewDatum[];
  accuracy?: { w: number | null; b: number | null };
  estimatedRating?: { w: number | null; b: number | null } | null;
  categoryCounts?: { w: Record<string, number>; b: Record<string, number> };
  phaseAccuracy?: { w: Record<string, PhaseInfo>; b: Record<string, PhaseInfo> };
  phases: string[];
}

/** Kategori yang ditandai di daftar langkah / grafik (buku terakhir, kesalahan, langkah bagus). */
export function importantCat(data: ReviewDatum[], i: number, lastBook: number): Cat | null {
  const d = data[i];
  if (!d) return null;
  if (i === lastBook) return "book";
  if (d.cat === "best" && data[i - 1] && data[i - 1].cat === "inaccuracy") return "best";
  if (d.cat === "blunder" || d.cat === "mistake" || d.cat === "miss" || d.cat === "great" || d.cat === "brilliant") return d.cat;
  return null;
}

export function lastBookIndex(data: ReviewDatum[] | null | undefined): number {
  if (!data) return -1;
  for (let i = data.length - 1; i >= 0; i--) if (data[i] && data[i].cat === "book") return i;
  return -1;
}
