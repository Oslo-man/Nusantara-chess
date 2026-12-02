import { GameHistoryRow } from "../../components/GameHistoryRow";
import { Link } from "../../components/Link";
import type { NcUser } from "../../lib/runtime";
import type { LessonsProgress } from "./useDashboard";
import type { useDashboard } from "./useDashboard";

type Summary = ReturnType<typeof useDashboard>["summary"];

interface HomeWidgetsSectionProps {
  user: NcUser | null;
  summary: Summary;
  lessons: LessonsProgress;
}

function lessonsText(l: LessonsProgress) {
  if (l.status === "error") return { count: "—", sub: "Gagal memuat progres lesson", pct: 0 };
  if (l.status === "loading") return { count: "—", sub: "pelajaran selesai", pct: 0 };
  return l.total > 0
    ? { count: l.completed + " / " + l.total, sub: "pelajaran selesai", pct: Math.round((l.completed / l.total) * 100) }
    : { count: "—", sub: "Data lesson tidak tersedia", pct: 0 };
}

export function HomeWidgetsSection({ user, summary, lessons }: HomeWidgetsSectionProps) {
  const games = summary ? summary.games : [];
  const emptyShown = !!summary && (summary.error || games.length === 0);
  const solved = summary ? summary.puzzleSolved : 0;
  const attempts = summary ? solved + summary.puzzleFailed : 0;
  const lesson = lessonsText(lessons);
  return (
    <section aria-labelledby="home-widgets-heading" className="home-widgets-section">
      <h2 id="home-widgets-heading" className="home-section-heading">Ringkasan progres</h2>
      <div className="home-widget-grid">
        <article className="home-widget-card" aria-labelledby="home-widget-recent-heading">
          <div className="home-widget-card-head">
            <h3 id="home-widget-recent-heading">Partai</h3>
            <Link href="/library" className="home-widget-link">Lihat semua</Link>
          </div>
          <div id="homeRecentGamesList" className="gh-list">
            {games.map((g, i) => (
              <GameHistoryRow key={g.id != null ? g.id : "i" + i} game={g} reviewHref={g.id != null ? "/gamereview?savedGameId=" + encodeURIComponent(g.id) : undefined} />
            ))}
          </div>
          <p id="homeRecentGamesEmpty" className="home-widget-empty" hidden={!emptyShown}>
            {summary && summary.error ? "Gagal memuat data partai terakhir." : "Belum ada partai online tercatat."}
          </p>
        </article>
        <article className="home-widget-card" aria-labelledby="home-widget-puzzle-heading">
          <div className="home-widget-card-head">
            <h3 id="home-widget-puzzle-heading">Puzzle</h3>
            <Link href="/puzzles" className="home-widget-link">Latihan</Link>
          </div>
          <p className="home-widget-big-stat" id="homePuzzleRating">{summary && summary.puzzleRating != null ? summary.puzzleRating : "—"}</p>
          <p className="home-widget-sub-stat" id="homePuzzleRecord">
            {summary && !summary.error ? (attempts > 0 ? solved + " terpecahkan dari " + attempts + " percobaan" : "Rating puzzle — belum ada percobaan") : "Rating puzzle"}
          </p>
        </article>
        <article className="home-widget-card" aria-labelledby="home-widget-lessons-heading">
          <div className="home-widget-card-head">
            <h3 id="home-widget-lessons-heading">Lesson</h3>
            <Link href="/lessons" className="home-widget-link">Lanjutkan</Link>
          </div>
          <p className="home-widget-big-stat" id="homeLessonsCount">{lesson.count}</p>
          <div className="home-progress-track" aria-hidden="true">
            <div className="home-progress-fill" id="homeLessonsProgressFill" style={{ width: lesson.pct + "%" }} />
          </div>
          <p className="home-widget-sub-stat" id="homeLessonsSub">{lesson.sub}</p>
        </article>
        <article className="home-widget-card home-widget-card-stats" aria-labelledby="home-widget-stats-heading">
          <div className="home-widget-card-head">
            <h3 id="home-widget-stats-heading">Statistik Partai</h3>
          </div>
          <div className="home-stats-grid">
            <div className="home-stats-cell">
              <span className="home-stats-cell-label"><img className="home-cat-icon" src="/images/bullet.svg" alt="" width="20" height="20" />Bullet</span>
              <span className="home-stats-cell-value" id="homeStatsBullet">{(user && user.gameCountBullet) || 0}</span>
            </div>
            <div className="home-stats-cell">
              <span className="home-stats-cell-label"><img className="home-cat-icon" src="/images/blitz.svg" alt="" width="20" height="20" />Blitz</span>
              <span className="home-stats-cell-value" id="homeStatsBlitz">{(user && user.gameCountBlitz) || 0}</span>
            </div>
            <div className="home-stats-cell">
              <span className="home-stats-cell-label"><img className="home-cat-icon" src="/images/rapid.svg" alt="" width="20" height="20" />Rapid</span>
              <span className="home-stats-cell-value" id="homeStatsRapid">{(user && user.gameCountRapid) || 0}</span>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
