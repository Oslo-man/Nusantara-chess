import { useCallback, useEffect, useState } from "react";
import { navigate } from "../router/navigation";
import { getApi } from "./runtime";
import { showSiteNav } from "../site-nav";
import type { NcApiError, NcUser } from "./runtime";

/** Pemilik pengguna aktif untuk halaman publik (leaderboard, lessons): tamu/anonim boleh. */
export function useCurrentUser(runtimeReady: boolean): { user: NcUser | null; ready: boolean } {
  const [state, setState] = useState<{ user: NcUser | null; ready: boolean }>({ user: null, ready: false });
  useEffect(() => {
    if (!runtimeReady) return;
    let alive = true;
    const api = getApi();
    const done = (user: NcUser | null) => {
      if (alive) setState({ user, ready: true });
    };
    if (api.isLoggedIn()) api.me().then(done, () => done(null));
    else done(null);
    return () => {
      alive = false;
    };
  }, [runtimeReady]);
  return state;
}

/** Menampilkan shell navigasi (sidebar/topbar/drawer) setelah pengguna diketahui. Halaman aktif dibaca dari router. */
export function useSiteNav(ready: boolean, user: NcUser | null): void {
  useEffect(() => {
    if (ready) showSiteNav(user);
  }, [ready, user]);
}

function redirectToLogin(guestBlocked: boolean): void {
  if (location.pathname === "/") return;
  let target = "/?next=" + encodeURIComponent(location.pathname + location.search);
  if (guestBlocked) target += "&guestBlocked=1";
  navigate(target, { replace: true });
}

export type GateStatus = "checking" | "offline" | "ready";

/**
 * Gerbang login untuk halaman terproteksi (pengganti requireAuth global).
 * - tanpa sesi / 401  -> ke beranda (?next=)
 * - server tak terjangkau -> status "offline" + retry (tombol atau event `online`)
 * - blockGuest -> akun tamu ditolak
 */
export function useAuthGate(runtimeReady: boolean, options: { blockGuest?: boolean } = {}): {
  status: GateStatus;
  user: NcUser | null;
  retry: () => void;
} {
  const blockGuest = !!options.blockGuest;
  const [state, setState] = useState<{ status: GateStatus; user: NcUser | null }>({ status: "checking", user: null });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!runtimeReady) return;
    let alive = true;
    const api = getApi();
    if (!api.isLoggedIn()) {
      redirectToLogin(false);
      return;
    }
    setState((s) => (s.status === "checking" ? s : { status: "checking", user: null }));
    api.verifySession().then(
      (user) => {
        if (!alive) return;
        if (blockGuest && user.isGuest) {
          redirectToLogin(true);
          return;
        }
        setState({ status: "ready", user });
      },
      (err: NcApiError) => {
        if (!alive) return;
        if (err && err.status === 401) {
          api.logout();
          redirectToLogin(false);
          return;
        }
        setState({ status: "offline", user: null });
      }
    );
    return () => {
      alive = false;
    };
  }, [runtimeReady, blockGuest, attempt]);

  useEffect(() => {
    if (state.status !== "offline") return;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [state.status, retry]);

  // Sesi hilang di tab lain / dibatalkan server -> keluar dari halaman terproteksi.
  useEffect(() => {
    if (!runtimeReady) return;
    const onLost = () => redirectToLogin(false);
    const onStorage = (e: StorageEvent) => {
      const api = getApi();
      if (e.key !== null && e.key !== api.TOKEN_KEY) return;
      if (!api.isLoggedIn()) onLost();
    };
    window.addEventListener("nusantara:session-invalid", onLost);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("nusantara:session-invalid", onLost);
      window.removeEventListener("storage", onStorage);
    };
  }, [runtimeReady]);

  return { status: state.status, user: state.user, retry };
}
