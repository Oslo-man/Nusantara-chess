import { useCallback, useSyncExternalStore } from "react";
import { getLanguage } from "../runtime";
import { PUZZLE_LANG } from "./i18n-data";
import type { PuzzleLang } from "./i18n-data";

export type { PuzzleLang };
export type Translate = (key: string) => string;

function normalize(code: string | null | undefined): PuzzleLang {
  return code === "en" ? "en" : "id";
}

/** Terjemahkan `key`; cadangan: bahasa Indonesia, lalu kunci itu sendiri (sama dengan t() lama). */
export function translate(lang: PuzzleLang, key: string): string {
  const own = PUZZLE_LANG[lang];
  return (own && own[key]) || PUZZLE_LANG.id[key] || key;
}

export function makeTranslate(lang: PuzzleLang): Translate {
  return (key) => translate(lang, key);
}

function currentLang(): PuzzleLang {
  const l = getLanguage();
  return normalize(l ? l.get() : "id");
}

function subscribe(cb: () => void): () => void {
  window.addEventListener("nusantara:language-changed", cb);
  return () => window.removeEventListener("nusantara:language-changed", cb);
}

/** Bahasa aktif (reaktif terhadap `nusantara:language-changed`). */
export function usePuzzleLang(): PuzzleLang {
  return useSyncExternalStore(subscribe, currentLang, () => "id");
}

/** `t(key)` yang berubah identitas saat bahasa berganti, sehingga komponen ikut render ulang. */
export function usePuzzleT(): { t: Translate; lang: PuzzleLang } {
  const lang = usePuzzleLang();
  const t = useCallback<Translate>((key) => translate(lang, key), [lang]);
  return { t, lang };
}
