import { useEffect, useState } from "react";
import type { RefObject } from "react";

export interface BoardSize {
  size: number;
  gap: number;
  height: number;
}

const round8 = (n: number) => Math.round(n / 8) * 8;

/** Ukuran papan menyesuaikan layar: tiga tata letak (sempit atas, vertikal, lebar) dengan papan kelipatan 8 px. */
export function useBoardSize(rootRef: RefObject<HTMLDivElement | null>, deps: unknown[]): BoardSize | null {
  const [box, setBox] = useState<BoardSize | null>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const update = () => {
      const W = root.clientWidth;
      if (!W) return;
      const topOff = root.getBoundingClientRect().top + window.scrollY;
      const bb = document.querySelector(".site-bottombar") as HTMLElement | null;
      const bottomH = bb && getComputedStyle(bb).display !== "none" ? bb.offsetHeight : 0;
      const H = Math.max(300, window.innerHeight - topOff - bottomH);
      const vertical = W < 1100, navTop = W < 516;
      const gap = vertical ? 6 : 10;
      const pt = document.getElementById("playerTop");
      const status = (pt && pt.offsetHeight) || (vertical ? 28 : 44);
      const evalW = 36, menuW = 400, boardMenuW = 17, gapW = 8, pad = 16;
      let size: number;
      if (navTop) {
        const p = 8, buttonsH = 40;
        const byH = H - (p + evalW + gapW + status + gapW + gapW + status + gap + buttonsH + gap + boardMenuW + p);
        size = round8(Math.min(byH, W - 2 * p));
      } else if (vertical) {
        const p = 8, buttonsH = 69;
        const byH = H - (status * 2 + gap * 3 + p * 2 + buttonsH);
        size = round8(Math.min(byH, W - (p + 28 + gap + gapW + boardMenuW + p)));
      } else {
        const buttonsH = 69;
        const byH = H - 2 * pad - (status * 2 + gap * 2) - (buttonsH + gap);
        size = round8(Math.min(byH, W - (pad + evalW + gap + gapW + boardMenuW + gapW + menuW + pad)));
      }
      size = Math.max(160, size);
      setBox((b) => (b && b.size === size && b.gap === gap && b.height === H ? b : { size, gap, height: H }));
    };
    update();
    const raf = requestAnimationFrame(update);
    window.addEventListener("resize", update);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    if (ro) ro.observe(root);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", update);
      if (ro) ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ukuran dihitung ulang saat `deps` berubah (mis. tampilan siap)
  }, deps);
  return box;
}
