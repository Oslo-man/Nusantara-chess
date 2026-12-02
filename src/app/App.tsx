import { useEffect } from "react";
import { Router } from "./Router";
import { SiteShell } from "./site-nav/SiteShell";
import type { SsrPageData } from "./ssr/types";

interface AppProps {
  /** halaman awal dirender server (hydrate) */
  ssrBootId?: number;
  ssrData?: SsrPageData;
}

/** Akar aplikasi: kerangka situs membungkus Router (halaman). */
export function App({ ssrBootId, ssrData }: AppProps) {
  // Sinyal "hidrasi selesai" untuk skrip lama (shared/i18n.js menunda terjemahan teks SSR sampai saat ini).
  useEffect(() => {
    const nc = ((window as unknown as { NusantaraChess?: Record<string, unknown> }).NusantaraChess ||= {});
    nc.hydrated = true;
    window.dispatchEvent(new Event("nusantara:hydrated"));
  }, []);
  return (
    <SiteShell ssr={ssrBootId !== undefined}>
      <Router ssrBootId={ssrBootId} ssrData={ssrData} />
    </SiteShell>
  );
}
