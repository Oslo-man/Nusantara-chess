import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { Link } from "../components/Link";
import { useNav } from "../lib/useNav";
import { getApi } from "../lib/runtime";
import { navigate } from "../router/navigation";
import { DefaultAvatar } from "../pages/profile/ProfileAvatar";
import { MENU_ITEMS, isCurrent } from "./menu";
import type { MenuItem } from "./menu";
import { getState, subscribe } from "./store";

const COLLAPSE_KEY = "nusantarachess_sidebar_collapsed";
const MORE_ICON = '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>';
const CHEVRON_LEFT_ICON = '<path d="M15 18l-6-6 6-6"/>';

const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
};

function Icon({ inner }: { inner: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: inner }} />
  );
}

function AvatarContent({ photo }: { photo?: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  return photo && failed !== photo ? <img src={photo} alt="" onError={() => setFailed(photo)} /> : <DefaultAvatar />;
}

function MenuLinks({ items, kind, path }: { items: MenuItem[]; kind: "sidebar" | "bottombar" | "drawer"; path: string }) {
  return (
    <>
      {items.map((item) => {
        const current = isCurrent(item, path);
        return (
          <Link
            key={item.href}
            className={"site-" + kind + "-link" + (current ? " is-current" : "")}
            href={item.href}
            aria-current={current ? "page" : undefined}
          >
            <Icon inner={item.icon} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </>
  );
}

function Sidebar({ path, collapsed, onToggle }: { path: string; collapsed: boolean; onToggle: () => void }) {
  const [logoFailed, setLogoFailed] = useState(false);
  return (
    <>
      <Link className="site-sidebar-header" href="/">
        <img src="/favicon.svg" alt="" style={logoFailed ? { display: "none" } : undefined} onError={() => setLogoFailed(true)} />
        <span className="site-sidebar-header-fallback" style={logoFailed ? { display: "flex" } : undefined}>N</span>
        <span className="site-sidebar-header-text">NusantaraChess</span>
      </Link>
      <nav className="site-sidebar-nav">
        <MenuLinks items={MENU_ITEMS} kind="sidebar" path={path} />
      </nav>
      <div className="site-sidebar-footer">
        <button type="button" className="site-sidebar-toggle" id="siteSidebarToggleBtn" aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"} onClick={onToggle}>
          <Icon inner={CHEVRON_LEFT_ICON} />
          <span>Ciutkan</span>
        </button>
      </div>
    </>
  );
}

function Topbar({ username, photo, extra, onAccount }: { username: string; photo?: string | null; extra: ReactNode; onAccount: () => void }) {
  const [logoFailed, setLogoFailed] = useState(false);
  return (
    <>
      <Link className="site-topbar-brand" href="/">
        <img src="/favicon.svg" alt="" style={logoFailed ? { display: "none" } : undefined} onError={() => setLogoFailed(true)} />
        <span>NusantaraChess</span>
      </Link>
      <div className="site-topbar-actions">
        {extra}
        <button type="button" className="site-account-btn" id="siteNavAccountBtn" aria-label={"Akun: " + username} onClick={onAccount}>
          <span className="site-account-avatar" id="siteNavTopAvatar"><AvatarContent photo={photo} /></span>
          <span className="site-account-name">{username}</span>
        </button>
      </div>
    </>
  );
}

/**
 * Kerangka situs: sidebar, topbar, bottombar, drawer, dan pembungkus `#route-outlet` (halaman).
 * Seluruhnya React; pohon elemennya selalu sama (hanya class dan bagian chrome yang berganti) sehingga
 * Router/halaman tidak pernah di-remount saat chrome muncul setelah login.
 */
export function SiteShell({ ssr, children }: { ssr?: boolean; children: ReactNode }) {
  const { user, topbarExtra, visible } = useSyncExternalStore(subscribe, getState, getState);
  const { path } = useNav();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const lastFocused = useRef<Element | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  const guest = !!(user && user.isGuest);
  const username = guest ? "Tamu" : user && user.username ? user.username : "Player";
  const photo = user ? user.profilePhoto : null;

  useEffect(() => {
    document.body.classList.toggle("has-site-topbar", visible);
  }, [visible]);

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    } catch {
      /* penyimpanan tidak tersedia */
    }
  }, [collapsed]);

  const openDrawer = () => {
    lastFocused.current = document.activeElement;
    setDrawerOpen(true);
  };
  const closeDrawer = () => {
    setDrawerOpen(false);
    if (lastFocused.current instanceof HTMLElement) lastFocused.current.focus();
  };

  useEffect(() => {
    if (!drawerOpen) return;
    if (closeBtn.current) closeBtn.current.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    const onPop = () => setDrawerOpen(false);
    document.addEventListener("keydown", onKey);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("popstate", onPop);
    };
  }, [drawerOpen]);

  function logout() {
    setDrawerOpen(false);
    try {
      getApi().logout();
    } catch {
      /* api belum dimuat: tidak ada sesi untuk dihapus */
    }
    navigate("/");
  }

  return (
    <>
      <div className={visible ? "site-shell" + (collapsed ? " is-sidebar-collapsed" : "") : "app-shell"}>
        {visible && (
          <aside className="site-sidebar" aria-label="Navigasi utama">
            <Sidebar path={path} collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
          </aside>
        )}
        <div className={visible ? "site-content" : "app-content"}>
          {visible && (
            <header className="site-topbar">
              <Topbar username={username} photo={photo} extra={topbarExtra} onAccount={openDrawer} />
            </header>
          )}
          <div id="route-outlet" data-ssr={ssr ? "1" : undefined}>
            {children}
          </div>
        </div>
      </div>
      {visible && (
        <nav className="site-bottombar" aria-label="Navigasi utama">
          <MenuLinks items={MENU_ITEMS.filter((i) => i.bottom)} kind="bottombar" path={path} />
          <button type="button" className="site-bottombar-more" id="siteNavMoreBtn" aria-haspopup="true" aria-expanded={drawerOpen ? "true" : "false"} onClick={openDrawer}>
            <Icon inner={MORE_ICON} />
            <span>Lainnya</span>
          </button>
        </nav>
      )}
      {visible && (
        <div
          className={"site-drawer-overlay" + (drawerOpen ? " is-open" : "")}
          id="siteNavOverlay"
          onClick={(e) => {
            const t = e.target as HTMLElement;
            if (t === e.currentTarget || (t.closest && t.closest("a[data-route-link]"))) closeDrawer();
          }}
        >
          <div className="site-drawer" role="dialog" aria-modal="true" aria-label="Menu navigasi">
            <div className="site-drawer-header">
              <span>Menu</span>
              <button type="button" className="site-drawer-close-btn" id="siteNavCloseBtn" aria-label="Tutup menu" ref={closeBtn} onClick={closeDrawer}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="6" y1="6" x2="18" y2="18" />
                  <line x1="18" y1="6" x2="6" y2="18" />
                </svg>
              </button>
            </div>
            <div className="site-drawer-user">
              <div className="site-drawer-user-avatar" id="siteNavDrawerAvatar"><AvatarContent photo={photo} /></div>
              <div className="site-drawer-user-name">{username}</div>
            </div>
            <Link href={"/?next=" + encodeURIComponent(path || "/") + "&guestBlocked=1"} className="site-drawer-guest-hint" id="siteNavDrawerGuestHint" hidden={!guest}>
              Daftar untuk simpan progres →
            </Link>
            <nav className="site-drawer-nav" aria-label="Menu halaman">
              <MenuLinks items={MENU_ITEMS} kind="drawer" path={path} />
            </nav>
            <div className="site-drawer-footer">
              <button type="button" className="site-drawer-logout-btn" id="siteNavLogoutBtn" onClick={logout}>
                <svg className="site-drawer-logout-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                  <path d="M10 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H10" />
                  <path d="M10 12h10" />
                  <path d="m16.5 8.5 3.5 3.5-3.5 3.5" />
                </svg>
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
