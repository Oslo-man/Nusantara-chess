import { useEffect, useRef, useState } from "react";
import { getApi } from "../../lib/runtime";
import type { LibraryGame, ProfileUser, RatingPoint } from "../../lib/runtime";

interface SummaryState {
  status: "loading" | "ready" | "error";
  user: ProfileUser | null;
  games: LibraryGame[];
}

export function useProfileSummary(enabled: boolean): SummaryState {
  const [state, setState] = useState<SummaryState>({ status: "loading", user: null, games: [] });
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    getApi()
      .getProfileSummary()
      .then(
        ({ user, recentGames }) => alive && setState({ status: "ready", user, games: recentGames || [] }),
        (err: unknown) => {
          console.error("[profile] Gagal memuat ringkasan:", err);
          if (alive) setState({ status: "error", user: null, games: [] });
        }
      );
    return () => {
      alive = false;
    };
  }, [enabled]);
  return state;
}

/** Riwayat rating per kategori, di-cache selama halaman terbuka. */
export function useRatingHistory(enabled: boolean, category: string): RatingPoint[] | null {
  const cache = useRef<Record<string, RatingPoint[]>>({});
  const [points, setPoints] = useState<RatingPoint[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const cached = cache.current[category];
    if (cached) {
      setPoints(cached);
      return;
    }
    let alive = true;
    setPoints(null);
    getApi()
      .getRatingHistory(category, 200)
      .then(
        (history) => history[category] || [],
        (err: unknown) => {
          console.error("[profile] Gagal memuat riwayat rating:", err);
          return [] as RatingPoint[];
        }
      )
      .then((list) => {
        cache.current[category] = list;
        if (alive) setPoints(list);
      });
    return () => {
      alive = false;
    };
  }, [enabled, category]);
  return points;
}
