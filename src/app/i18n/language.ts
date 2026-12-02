export interface Language {
  SUPPORTED: Array<{ code: string; label: string }>;
  get(): string;
  set(code: string): string;
}

const STORAGE_KEY = "nusantara_lang";
const DEFAULT_LANG = "id";
const SUPPORTED = [
  { code: "id", label: "Indonesia" },
  { code: "en", label: "English" }
];

function isSupported(code: string | null): boolean {
  for (let i = 0; i < SUPPORTED.length; i++) {
    if (SUPPORTED[i].code === code) return true;
  }
  return false;
}

function get(): string {
  let stored: string | null = null;
  try { stored = localStorage.getItem(STORAGE_KEY); } catch (e) { }
  return isSupported(stored) ? (stored as string) : DEFAULT_LANG;
}

function applyToDocument(code: string): void {
  try { document.documentElement.lang = code; } catch (e) { }
}

function announce(code: string): void {
  try {
    window.dispatchEvent(new CustomEvent("nusantara:language-changed", { detail: { lang: code } }));
  } catch (e) { }
}

function set(code: string): string {
  if (!isSupported(code)) return get();
  try { localStorage.setItem(STORAGE_KEY, code); } catch (e) { }
  applyToDocument(code);
  announce(code);
  return code;
}

/** Aman diimpor di SSR: tidak menyentuh `window`/`document` sampai dipanggil. */
export const language: Language = { SUPPORTED, get, set };

/** Pasang efek browser: atribut `<html lang>` dan sinkronisasi antar-tab. Dipanggil sekali dari main.tsx. */
export function installLanguage(): void {
  window.NusantaraChess = window.NusantaraChess || {};
  window.NusantaraChess.language = language;
  window.addEventListener("storage", function (e) {
    if (e.key !== STORAGE_KEY) return;
    const code = get();
    applyToDocument(code);
    announce(code);
  });
  applyToDocument(get());
}
