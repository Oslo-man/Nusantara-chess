import { DEFAULT_AVATAR_SVG, MENU_ITEMS, iconSvg } from "./menu";
import { showSiteNav } from "./index";
import { getState, setUser } from "./store";
import type { NcUser } from "../lib/runtime";

type AvatarEl = HTMLElement & { __profileAvatarBound?: boolean };

function renderProfileAvatar(el: HTMLElement | null, photo: string | null | undefined): void {
  if (!el) return;
  if (photo) {
    let img = el.querySelector("img.profile-avatar-img") as HTMLImageElement | null;
    if (!img) {
      el.textContent = "";
      img = document.createElement("img");
      img.className = "profile-avatar-img";
      img.alt = "";
      el.appendChild(img);
    }
    img.onerror = () => renderProfileAvatar(el, null);
    if (img.getAttribute("src") !== photo) img.setAttribute("src", photo);
  } else if (!el.querySelector("svg.avatar-default-icon")) {
    el.innerHTML = DEFAULT_AVATAR_SVG;
  }
}

function bindProfileAvatar(el: AvatarEl | null): void {
  if (!el || el.__profileAvatarBound) return;
  el.__profileAvatarBound = true;
  const paint = () => {
    const u = (window as unknown as { NusantaraChess: { currentUser?: NcUser } }).NusantaraChess.currentUser;
    renderProfileAvatar(el, u && u.profilePhoto ? u.profilePhoto : null);
  };
  const onUpdate = () => {
    if (!el.isConnected) {
      window.removeEventListener("nusantara:user-updated", onUpdate);
      return;
    }
    paint();
  };
  window.addEventListener("nusantara:user-updated", onUpdate);
  paint();
}

/**
 * Jembatan untuk halaman lama (play/bot/puzzles/gamereview) yang masih memanggil global.
 * Dipasang sekali dari main.tsx; halaman React tidak memakainya (pakai `showSiteNav`).
 */
export function installSiteNavBridge(): void {
  const nc = ((window as unknown as { NusantaraChess?: Record<string, unknown> }).NusantaraChess ||= {});
  nc.initSiteNav = (user: NcUser | null) => {
    showSiteNav(user);
    return document.getElementById("route-outlet");
  };
  nc.updateAccountInfo = (user: NcUser) => setUser(user);
  nc.DEFAULT_AVATAR_SVG = DEFAULT_AVATAR_SVG;
  nc.renderProfileAvatar = renderProfileAvatar;
  nc.bindProfileAvatar = bindProfileAvatar;
  nc.navIconSvg = (href: string) => {
    const item = MENU_ITEMS.find((m) => m.href === href);
    return item ? iconSvg(item.icon) : "";
  };
  window.addEventListener("nusantara:user-updated", (e) => {
    const detail = (e as CustomEvent<{ user: NcUser }>).detail;
    if (getState().visible && detail) setUser(detail.user);
  });
}
