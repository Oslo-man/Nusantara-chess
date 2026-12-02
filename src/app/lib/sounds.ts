export type SoundKind = "move" | "capture" | "check" | "castle" | "promote";

const FILES: Record<SoundKind, string> = {
  move: "sounds/move-self.mp3",
  capture: "sounds/capture.mp3",
  check: "sounds/move-check.mp3",
  castle: "sounds/castle.mp3",
  promote: "sounds/promote.mp3"
};

const cache: Partial<Record<SoundKind, HTMLAudioElement>> = {};
let preloaded = false;

export function preloadSounds(): void {
  if (preloaded || typeof Audio === "undefined") return;
  preloaded = true;
  (Object.keys(FILES) as SoundKind[]).forEach((k) => {
    try {
      const a = new Audio(FILES[k]);
      a.preload = "auto";
      cache[k] = a;
    } catch {
      /* suara tidak tersedia */
    }
  });
}

export function playSound(kind: SoundKind): void {
  if (typeof Audio === "undefined") return;
  try {
    const base = cache[kind];
    const node = base ? (base.cloneNode(true) as HTMLAudioElement) : new Audio(FILES[kind]);
    node.volume = 1;
    const p = node.play();
    if (p && typeof p.catch === "function") p.catch(() => undefined);
  } catch {
    /* diabaikan */
  }
}
