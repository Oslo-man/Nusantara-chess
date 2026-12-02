import type { ReactNode } from "react";
import type { NcUser } from "../lib/runtime";
import { setTopbarExtra as setExtra, setUser, showChrome } from "./store";

/** Tampilkan chrome navigasi (sekali tampil, tetap ada antar halaman) dan set pengguna aktif. Hanya dari efek/handler. */
export function showSiteNav(user: NcUser | null): void {
  showChrome();
  setUser(user);
}

/** Isi tambahan di sisi kiri tombol akun pada topbar (null untuk menghapus). */
export function setTopbarExtra(node: ReactNode): void {
  setExtra(node);
}
