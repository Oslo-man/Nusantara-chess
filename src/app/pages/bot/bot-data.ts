import { SORTED_BOTS } from "./bot-roster";
import { normalizeCharacter } from "../../lib/bot/engine-files";

/** Data tampilan lawan di layar permainan (sama dengan g_characterInfo/Titles/Avatars/Flag di versi lama). */
const TITLES: Record<string, string> = { ilham: "NM", josep: "NM", fahri: "NM" };

/**
 * Cadangan netral (siluet) bila gambar bot tidak ada / gagal dimuat.
 * Dulu memakai foto Fahri, sehingga bot tanpa gambar tampil dengan wajah Fahri.
 */
export const DEFAULT_OPPONENT_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#939291">' +
      '<circle cx="12" cy="8" r="4.2"/><path d="M3.8 21.2c0-4.5 3.7-8.1 8.2-8.1s8.2 3.6 8.2 8.1z"/></svg>'
  );
export const OPPONENT_FLAG = "🇮🇩";

export interface OpponentInfo {
  id: string;
  /** mis. "Udin 1250" (Fahri tampil sebagai "Fahri serius 2300") */
  displayName: string;
  /** tanpa angka Elo, mis. "Udin" (Fahri: "Fahri serius", dipakai di PGN) */
  shortName: string;
  /** nama tampilan dari roster tanpa Elo, mis. "Udin" / "Fahri" */
  name: string;
  /** Elo dari roster; null bila bot tidak ada di roster */
  elo: number | null;
  title: string;
  /** images/<image || id>.svg */
  avatar: string;
}

export function opponentInfo(character: string): OpponentInfo {
  const id = normalizeCharacter(character || "fahri");
  const bot = SORTED_BOTS.find((b) => b.id === id);
  const displayName = id === "fahri" ? "Fahri serius 2300" : bot ? bot.name + " " + bot.elo : id;
  return {
    id,
    displayName,
    shortName: displayName.replace(/\s*\d+$/, ""),
    name: bot ? bot.name : id,
    elo: bot ? bot.elo : null,
    title: TITLES[id] || "",
    avatar: "images/" + ((bot && bot.image) || id) + ".svg"
  };
}
