import "./guard/boot-lock";
import { installLanguage } from "./i18n/language";
import { installI18n } from "./i18n/dom-translate";
import { installApiGlobals } from "./lib/api-client";
import { installImageResize } from "./lib/image-resize";
import { installPieceSet } from "./lib/piece-set";
import { createRoot, hydrateRoot } from "react-dom/client";
import { App } from "./App";
import { getSnapshot, navigate, installNavigation } from "./router/navigation";
import { normalizeHref, resolveRoute } from "./routes";
import type { SsrPageData } from "./ssr/types";
import { installSiteNavBridge } from "./site-nav/legacy-bridge";

const w = window as unknown as { NusantaraChess?: Record<string, unknown> };
w.NusantaraChess = w.NusantaraChess || {};
w.NusantaraChess.router = Object.assign((w.NusantaraChess.router as object) || {}, {
  navigate,
  normalizeHref,
  resolveRoute
});

// Urutan penting: bahasa dulu (atribut <html lang>), lalu penerjemah DOM, lalu sisa global kompat.
installLanguage();
installI18n();
installApiGlobals();
installImageResize();
installPieceSet();
installSiteNavBridge();

// Template HTML memuat <div id="app-root"> berisi pembungkus + #route-outlet (lihat public/index.html).
let appRoot = document.getElementById("app-root");
if (!appRoot) {
  // Template lama di cache: buang outlet yatim, lalu buat akar baru.
  const stale = document.getElementById("route-outlet");
  if (stale) stale.remove();
  appRoot = document.createElement("div");
  appRoot.id = "app-root";
  document.body.appendChild(appRoot);
}
const outlet = document.getElementById("route-outlet");

installNavigation();

function readSsrData(): SsrPageData | undefined {
  try {
    const el = document.getElementById("__SSR_DATA__");
    const data = el && el.textContent ? (JSON.parse(el.textContent) as SsrPageData) : undefined;
    if (data && data.kind === "public-profile" && data.user.photoInDom) {
      const img = document.querySelector("#profileAvatar img");
      data.user.profilePhoto = (img && img.getAttribute("src")) || "";
    }
    return data;
  } catch {
    return undefined;
  }
}

if (outlet && outlet.hasAttribute("data-ssr") && outlet.firstChild) {
  hydrateRoot(appRoot, <App ssrBootId={getSnapshot().id} ssrData={readSsrData()} />, {
    onRecoverableError(error: unknown) {
      console.warn("[ssr] hydrate dipulihkan:", error, (error as { cause?: unknown } | null)?.cause);
    }
  });
} else {
  createRoot(appRoot).render(<App />);
}
