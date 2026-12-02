import { useCallback, useEffect, useState } from "react";
import { getApi } from "../../lib/runtime";
import type { LibraryGame, ProfileUser } from "../../lib/runtime";
import type { SsrPageData } from "../../ssr/types";

type ProfileData = Extract<SsrPageData, { kind: "public-profile" }>;

const SAFE_PHOTO = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const PAGE_SIZE = 20;

export type MoreLabel = "Lihat Semua" | "Muat lebih banyak" | "Gagal memuat. Coba lagi";

export function usePublicProfile(ssr: ProfileData | undefined, enabled: boolean, username: string) {
  const [user, setUser] = useState<ProfileUser | null>(ssr ? ssr.user : null);
  const [recent, setRecent] = useState<LibraryGame[]>(ssr ? ssr.recentGames : []);
  const [total, setTotal] = useState(ssr ? ssr.totalGames : 0);
  const [notFound, setNotFound] = useState(false);
  const needsFetch = !ssr;

  useEffect(() => {
    if (!enabled || !needsFetch) return;
    if (!username) {
      setNotFound(true);
      return;
    }
    let alive = true;
    getApi()
      .getPublicProfile(username)
      .then(
        (data) => {
          if (!alive) return;
          const photo = data.user.profilePhoto;
          setUser({ ...data.user, profilePhoto: photo && SAFE_PHOTO.test(photo) ? photo : null });
          setRecent(data.recentGames || []);
          setTotal(data.totalGames == null ? (data.recentGames || []).length : data.totalGames);
        },
        (err: unknown) => {
          console.error("[public-profile] Gagal memuat profil:", err);
          if (alive) setNotFound(true);
        }
      );
    return () => {
      alive = false;
    };
  }, [enabled, needsFetch, username]);

  useEffect(() => {
    if (user) document.title = user.username + " — Profil NusantaraChess";
  }, [user]);

  // "Lihat Semua": klik pertama mengganti daftar ringkas dengan halaman 1 (20 partai), lalu menambah.
  const [more, setMore] = useState<{ games: LibraryGame[] | null; page: number; totalPages: number; busy: boolean; label: MoreLabel }>({
    games: null,
    page: 0,
    totalPages: 1,
    busy: false,
    label: "Lihat Semua"
  });

  const loadMore = useCallback(async () => {
    if (more.busy) return;
    setMore((m) => ({ ...m, busy: true }));
    try {
      const data = await getApi().getPublicProfileGames(username, more.page + 1, PAGE_SIZE);
      setMore((m) => ({
        games: (m.games || []).concat(data.games),
        page: data.page,
        totalPages: data.totalPages,
        busy: false,
        label: "Muat lebih banyak"
      }));
    } catch {
      setMore((m) => ({ ...m, busy: false, label: "Gagal memuat. Coba lagi" }));
    }
  }, [more.busy, more.page, username]);

  const games = more.games || recent;
  const moreHidden = more.games === null ? !(total > recent.length) : more.page >= more.totalPages;
  return { user, games, total, notFound, more: { hidden: moreHidden, busy: more.busy, label: more.label, onClick: loadMore } };
}
