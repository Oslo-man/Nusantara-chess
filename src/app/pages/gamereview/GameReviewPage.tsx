import { useCallback, useEffect, useRef, useState } from "react";
import { AuthGateOverlay } from "../../components/AuthGateOverlay";
import { useAuthGate, useSiteNav } from "../../lib/auth";
import { useRuntime } from "../../lib/runtime";
import { Game } from "./Game";
import { BoardMenu } from "./BoardMenu";
import { Settings } from "./Settings";
import { Menu } from "./Menu";
import { GameButtons } from "./GameButtons";
import { ReviewProvider } from "./ReviewContext";
import { Toast } from "./Toast";
import { useBoardSize } from "./useBoardSize";
import { useReview } from "./useReview";

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  const tag = el && el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || !!(el && el.isContentEditable);
};

export function GameReviewPage() {
  const runtime = useRuntime(["chessJs"]);
  const gate = useAuthGate(runtime);
  const ready = gate.status === "ready";
  useSiteNav(ready, gate.user);
  const { controller, state } = useReview(ready);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const box = useBoardSize(rootRef, [ready]);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  // Game dari tautan (`?savedGameId=`, `?publicGameId=`, `?handoff=1`): dimuat sekali per controller.
  useEffect(() => {
    if (!controller) return;
    void controller.loadFromParams(location.search).then((loaded) => {
      if (loaded && new URLSearchParams(location.search).get("scan") === "1") {
        const p = new URLSearchParams(location.search);
        p.delete("scan");
        try {
          history.replaceState(history.state, "", location.pathname + (p.toString() ? "?" + p : "") + location.hash);
        } catch {
          /* riwayat tidak tersedia */
        }
      }
    });
  }, [controller]);

  // Tab disembunyikan: hentikan mesin. Tampil lagi: lanjutkan.
  useEffect(() => {
    if (!controller) return;
    const onVis = () => controller.onVisibility(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [controller]);

  // Pintasan keyboard: panah = navigasi, spasi = putar otomatis.
  useEffect(() => {
    if (!controller) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "ArrowLeft") { e.preventDefault(); controller.goPrev(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); controller.goNext(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); controller.goStart(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); controller.goEnd(); }
      else if (e.key === " " && tag !== "BUTTON") { e.preventDefault(); controller.toggleAutoPlay(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [controller]);

  // Menu pengaturan: klik di luar menutupnya.
  useEffect(() => {
    if (!settingsOpen) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      const btn = document.getElementById("settingsBtn");
      if ((settingsRef.current && settingsRef.current.contains(t)) || (btn && btn.contains(t))) return;
      setSettingsOpen(false);
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  }, [settingsOpen]);
  useEffect(() => {
    if (!settingsOpen || !settingsRef.current) return;
    const first = settingsRef.current.querySelector("input,button") as HTMLElement | null;
    if (first) first.focus();
  }, [settingsOpen]);

  // Pada layar kecil, game yang baru dimuat menggulir ke papan.
  useEffect(() => {
    if (!state.scrollKey) return;
    if (window.matchMedia && window.matchMedia("(max-width:1079px)").matches) {
      try {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
        window.scrollTo(0, 0);
      }
    }
  }, [state.scrollKey]);

  const style = box ? ({ "--bsize": box.size + "px", "--gap": box.gap + "px", "--bc-h": box.height + "px" } as React.CSSProperties) : undefined;
  return (
    <ReviewProvider value={{ controller, state, user: gate.user }}>
      <AuthGateOverlay hidden={ready} status={gate.status === "offline" ? "offline" : "checking"} onRetry={gate.retry} />
      <h1 className="sr-only">Game Review</h1>
      <div className="bc-root" id="bcRoot" ref={rootRef}>
        <main className="bc-main" id="bcMain" style={style}>
          <div ref={settingsRef} style={{ display: "contents" }}>
            <Settings open={settingsOpen} onClose={() => { setSettingsOpen(false); const b = document.getElementById("settingsBtn"); if (b) b.focus(); }} />
          </div>
          <div className="bc-left">
            <Game />
            <BoardMenu settingsOpen={settingsOpen} onToggleSettings={() => setSettingsOpen((o) => !o)} onCloseSettings={closeSettings} />
            <div className="bc-below"><GameButtons variant="below" /></div>
          </div>
          <Menu />
        </main>
      </div>
      <Toast />
    </ReviewProvider>
  );
}
