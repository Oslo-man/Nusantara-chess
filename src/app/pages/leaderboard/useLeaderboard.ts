import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { getApi } from "../../lib/runtime";
import type { LeaderboardEntry, MyRank, NcApiError, PlayerSearchHit } from "../../lib/runtime";
import type { SsrLeaderboardCategory, SsrPageData } from "../../ssr/types";

type LeaderboardData = Extract<SsrPageData, { kind: "leaderboard" }>;

export const LEADERBOARD_CATEGORIES: Array<[SsrLeaderboardCategory, string]> = [
  ["bullet", "Bullet"],
  ["blitz", "Blitz"],
  ["rapid", "Rapid"],
  ["puzzle", "Puzzle"]
];

const SEARCH_DEBOUNCE_MS = 300;

function isCategory(value: string | null): value is SsrLeaderboardCategory {
  return LEADERBOARD_CATEGORIES.some(([c]) => c === value);
}

function categoryFromUrl(): SsrLeaderboardCategory {
  const raw = new URLSearchParams(location.search).get("category");
  return isCategory(raw) ? raw : "bullet";
}

interface BoardState {
  status: "loading" | "ready" | "error";
  rows: LeaderboardEntry[];
  myRank: MyRank | null;
  error: string;
}

interface SearchState {
  results: PlayerSearchHit[] | null;
  failed: boolean;
}

interface Options {
  ssr?: LeaderboardData;
  /** runtime global + pengguna sudah diketahui */
  enabled: boolean;
  username: string | null;
}

export function useLeaderboard({ ssr, enabled, username }: Options) {
  const [category, setCategory] = useState<SsrLeaderboardCategory>(() => (ssr ? ssr.category : categoryFromUrl()));
  const [board, setBoard] = useState<BoardState>(() => ({
    status: ssr ? "ready" : "loading",
    rows: ssr ? ssr.rows : [],
    myRank: null,
    error: ""
  }));
  // Data SSR hanya berlaku untuk kategori awal; setelah dipakai sekali, selalu ambil dari API.
  const ssrCategory = useRef<SsrLeaderboardCategory | null>(ssr ? ssr.category : null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const api = getApi();
    const usingSsr = ssrCategory.current === category;
    ssrCategory.current = null;

    if (usingSsr) {
      // Baris sudah dirender server; yang belum diketahui hanya peringkat pengguna sendiri.
      if (username) {
        api.getLeaderboard(category, 50).then(
          (data) => alive && setBoard((b) => ({ ...b, myRank: data.myRank || null })),
          () => undefined
        );
      }
      return () => {
        alive = false;
      };
    }

    setBoard({ status: "loading", rows: [], myRank: null, error: "" });
    const request = api.isLoggedIn() ? api.getLeaderboard(category, 50) : api.getPublicLeaderboard(category, 50);
    request.then(
      (data) => alive && setBoard({ status: "ready", rows: data.leaderboard, myRank: data.myRank || null, error: "" }),
      (err: NcApiError) =>
        alive && setBoard({ status: "error", rows: [], myRank: null, error: err.message || "Gagal memuat leaderboard." })
    );
    return () => {
      alive = false;
    };
  }, [category, enabled, username]);

  const selectCategory = useCallback(
    (next: SsrLeaderboardCategory) => {
      if (next === category) return;
      setCategory(next);
      history.replaceState(null, "", "/leaderboard" + (next === "bullet" ? "" : "?category=" + next));
    },
    [category]
  );

  // ----- pencarian pemain -----
  const [query, setQuery] = useState(() => (ssr ? ssr.searchQuery : new URLSearchParams(location.search).get("search") || ""));
  const [search, setSearch] = useState<SearchState>(() => ({ results: ssr ? ssr.searchResults : null, failed: false }));
  const searchSeq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const runSearch = useCallback(async (raw: string) => {
    const q = raw.trim();
    const mine = ++searchSeq.current;
    if (q.length < 2) {
      setSearch({ results: null, failed: false });
      return;
    }
    try {
      const results = await getApi().searchPlayers(q, 8);
      if (mine === searchSeq.current) setSearch({ results, failed: false });
    } catch {
      if (mine === searchSeq.current) setSearch({ results: [], failed: true });
    }
  }, []);

  // Query dari URL tanpa hasil SSR: jalankan sekali setelah API siap.
  const initialSearchDone = useRef(false);
  useEffect(() => {
    if (!enabled || initialSearchDone.current) return;
    initialSearchDone.current = true;
    if (query && search.results === null) runSearch(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hanya sekali, saat API siap
  }, [enabled]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onQueryChange = useCallback(
    (value: string) => {
      setQuery(value);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => runSearch(value), SEARCH_DEBOUNCE_MS);
    },
    [runSearch]
  );

  const onSearchSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      clearTimeout(timer.current);
      runSearch(query);
    },
    [query, runSearch]
  );

  return { category, selectCategory, board, query, onQueryChange, onSearchSubmit, search };
}
