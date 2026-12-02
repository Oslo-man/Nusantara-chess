import { useEffect, useLayoutEffect, useState } from "react";

const MIN_CELL = 28;
const MAX_CELL = 88;

/** Ukuran kotak papan dari ruang yang tersedia (algoritma sama dengan RecalcCellSize versi lama). */
function measureCellSize(): number {
  const mainContent = document.querySelector(".main-content");
  let availW = window.innerWidth - 16;
  let availH = window.innerHeight - 16;
  const desktop = window.innerWidth >= 900;
  const widthSource = desktop ? document.querySelector(".board-wrapper") || mainContent : mainContent;
  if (widthSource) {
    const r = widthSource.getBoundingClientRect();
    if (r.width > 10) availW = r.width;
  }
  if (mainContent) {
    const r = mainContent.getBoundingClientRect();
    if (r.height > 10) availH = r.height;
  }
  const chrome = desktop ? [".app-header", ".opponent-row", ".player-panel"] : [".app-header", ".opponent-row", ".player-panel", ".controls-panel", ".history-nav-row"];
  let chromeH = 0;
  for (const sel of chrome) {
    const el = document.querySelector(sel);
    if (el) chromeH += el.getBoundingClientRect().height;
  }
  availH = availH - chromeH - 12;
  availW = availW - 6;
  const size = Math.floor(Math.min(availW, availH) / 8);
  return Math.max(MIN_CELL, Math.min(MAX_CELL, size));
}

/** `active` = layar permainan sedang tampil (saat tersembunyi ukurannya tidak bisa diukur). `layoutKey` memicu ukur ulang. */
export function useCellSize(active: boolean, layoutKey: unknown): number {
  const [size, setSize] = useState(44);
  useLayoutEffect(() => {
    if (active) setSize(measureCellSize());
  }, [active, layoutKey]);
  useEffect(() => {
    if (!active) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => setSize(measureCellSize());
    const onOrientation = () => {
      t = setTimeout(onResize, 200);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onOrientation);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onOrientation);
      clearTimeout(t);
    };
  }, [active]);
  return size;
}
