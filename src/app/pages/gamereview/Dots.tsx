import { useEffect, useState } from "react";

/** Titik animasi "…" (0–3 titik tiap 300 ms) selama `active`. */
export function useDots(active: boolean): string {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setN((v) => (v + 1) % 4), 300);
    return () => clearInterval(t);
  }, [active]);
  return ".".repeat(n);
}
