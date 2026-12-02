import { useEffect, useState } from "react";
import { getApi } from "../../lib/runtime";
import type { LibraryGame, NcUser } from "../../lib/runtime";

interface Summary {
  puzzleRating: number | null;
  puzzleSolved: number;
  puzzleFailed: number;
  games: LibraryGame[];
  error: boolean;
}

export interface LessonsProgress {
  status: "loading" | "ready" | "error";
  total: number;
  completed: number;
}

/** Data dasbor beranda: ringkasan puzzle + partai terakhir, dan progres lesson. */
export function useDashboard(active: boolean, user: NcUser | null) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [lessons, setLessons] = useState<LessonsProgress>({ status: "loading", total: 0, completed: 0 });
  const username = user ? user.username : null;

  useEffect(() => {
    if (!active || !username) return;
    let alive = true;
    getApi()
      .getProfileSummary()
      .then(
        (data) =>
          alive &&
          setSummary({
            puzzleRating: data.user.puzzleRating == null ? null : data.user.puzzleRating,
            puzzleSolved: data.user.puzzleSolved || 0,
            puzzleFailed: ((data.user as unknown as { puzzleFailed?: number }).puzzleFailed) || 0,
            games: data.recentGames || [],
            error: false
          }),
        () => alive && setSummary({ puzzleRating: null, puzzleSolved: 0, puzzleFailed: 0, games: [], error: true })
      );
    Promise.all([getApi().getLessonDefinitions(), getApi().getLessonProgress()]).then(
      ([defs, ids]) => {
        if (!alive) return;
        const all = defs && Array.isArray(defs.lessons) ? defs.lessons : [];
        const done = new Set(ids);
        setLessons({ status: "ready", total: all.length, completed: all.filter((l) => done.has(l.id)).length });
      },
      () => alive && setLessons({ status: "error", total: 0, completed: 0 })
    );
    return () => {
      alive = false;
    };
  }, [active, username]);

  return { summary, lessons };
}
