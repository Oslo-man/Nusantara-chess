import { useCallback, useEffect, useState } from "react";
import { navigate } from "../../router/navigation";
import { getApi } from "../../lib/runtime";
import { showSiteNav } from "../../site-nav";
import type { NcApiError, NcUser } from "../../lib/runtime";

export type HomeView = "landing" | "level" | "menu";
export type AuthTab = "login" | "register";

const NEXT_PATTERN = /^\/(?!\/)[A-Za-z0-9_\-/]*(\?.*)?$/;

function nextParam(search: string): string | null {
  const next = new URLSearchParams(search).get("next");
  return next && NEXT_PATTERN.test(next) ? next : null;
}

/**
 * Mesin status beranda: landing -> (modal masuk/daftar) -> pilih level -> dasbor.
 * Pengganti `showMenu/showLanding/openAuthModal` yang dulu mengutak-atik class lewat DOM.
 */
export function useHome(runtimeReady: boolean, search: string) {
  const [view, setView] = useState<HomeView>("landing");
  const [user, setUser] = useState<NcUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<AuthTab>("login");
  const [registerNotice, setRegisterNotice] = useState("");

  const showMenu = useCallback(
    (u: NcUser) => {
      setAuthOpen(false);
      setUser(u);
      if (u.levelChosen === 0 || u.levelChosen === false) {
        setView("level");
        return;
      }
      setView("menu");
      const next = nextParam(search);
      if (next) navigate(next, { replace: true });
    },
    [search]
  );

  const openAuth = useCallback((tab: AuthTab = "login") => {
    setAuthTab(tab);
    setAuthOpen(true);
  }, []);
  const closeAuth = useCallback(() => setAuthOpen(false), []);

  // Cek sesi yang sudah ada.
  useEffect(() => {
    if (!runtimeReady) return;
    let alive = true;
    const api = getApi();
    const next = nextParam(search);
    const toLanding = () => {
      setView("landing");
      if (next) openAuth("login");
    };
    if (!api.isLoggedIn()) {
      toLanding();
      return;
    }
    api.verifySession().then(
      (u) => {
        if (!alive) return;
        if (u.isGuest && new URLSearchParams(search).get("guestBlocked") === "1") {
          setView("landing");
          setRegisterNotice("Fitur ini butuh akun - daftar dulu atau masuk untuk melanjutkan.");
          openAuth("register");
          return;
        }
        showMenu(u);
      },
      (err: NcApiError) => {
        if (!alive) return;
        if (err && err.status === 401) api.logout();
        else if (api.isLoggedIn()) window.addEventListener("online", () => location.reload(), { once: true });
        toLanding();
      }
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cek sesi hanya sekali saat runtime siap
  }, [runtimeReady]);

  // Shell navigasi hanya ada saat dasbor tampil.
  useEffect(() => {
    if (view === "menu" && user) showSiteNav(user);
  }, [view, user]);

  // Kelas body untuk mengunci scroll saat modal terbuka.
  useEffect(() => {
    document.body.classList.toggle("auth-modal-open", authOpen || view === "level");
    return () => document.body.classList.remove("auth-modal-open");
  }, [authOpen, view]);

  // Esc menutup modal masuk/daftar.
  useEffect(() => {
    if (!authOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAuthOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [authOpen]);

  return { view, user, setUser, authOpen, authTab, setAuthTab, registerNotice, openAuth, closeAuth, showMenu };
}
