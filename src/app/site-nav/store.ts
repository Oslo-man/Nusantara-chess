import type { ReactNode } from "react";
import type { NcUser } from "../lib/runtime";

/** State kecil yang dibaca SiteNav: pengguna aktif + slot tambahan di topbar. Aman diimpor saat SSR. */
interface SiteNavState {
  user: NcUser | null;
  topbarExtra: ReactNode;
  /** chrome navigasi tampil (sekali tampil, tetap ada antar halaman) */
  visible: boolean;
}

let state: SiteNavState = { user: null, topbarExtra: null, visible: false };
const listeners = new Set<() => void>();

function set(next: SiteNavState) {
  state = next;
  listeners.forEach((l) => l());
}

export const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const getState = () => state;
export const setUser = (user: NcUser | null) => set({ ...state, user });
export const showChrome = () => {
  if (!state.visible) set({ ...state, visible: true });
};
export const setTopbarExtra = (topbarExtra: ReactNode) => set({ ...state, topbarExtra });
