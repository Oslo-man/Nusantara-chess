/** Berkas Web Worker mesin per karakter (sama dengan g_characterFiles / g_engineFiles di legacy). */
const ENGINE_FILES: Record<string, string> = {
  udin: "vendor/chess-engines/udin.js",
  adit: "vendor/chess-engines/adit.js",
  dimas: "vendor/chess-engines/dimas.js",
  agus: "vendor/chess-engines/agus.js",
  ilham: "vendor/chess-engines/ilham.js",
  josep: "vendor/chess-engines/josep.js",
  asep: "vendor/chess-engines/asep.js",
  fahri: "vendor/chess-engines/fahriengine.js"
};

/** Karakter tak dikenal dianggap Fahri (aturan lama pada pemulihan sesi). */
export function normalizeCharacter(character: string): string {
  return Object.prototype.hasOwnProperty.call(ENGINE_FILES, character) ? character : "fahri";
}

export function engineFileFor(character: string): string {
  return ENGINE_FILES[normalizeCharacter(character)];
}
