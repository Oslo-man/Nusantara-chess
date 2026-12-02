import { useState } from "react";
import { GameHistoryRow } from "../../components/GameHistoryRow";
import { countryLabel } from "../../lib/runtime";
import { ProfileHero } from "./ProfileHero";
import { RatingChart } from "./RatingChart";
import { useProfileSummary, useRatingHistory } from "./useProfile";

const CHART_TABS: Array<[string, string]> = [["bullet", "Bullet"], ["blitz", "Blitz"], ["rapid", "Rapid"], ["puzzle", "Puzzle"]];

export function ProfileMain({ enabled }: { enabled: boolean }) {
  const summary = useProfileSummary(enabled);
  const [category, setCategory] = useState("bullet");
  const points = useRatingHistory(enabled, category);
  const { user, games, status } = summary;
  const emptyShown = status === "error" || (status === "ready" && games.length === 0);

  return (
    <main className="profile-page">
      <ProfileHero user={user} showCountry country={user ? countryLabel(user.country) : ""} />
      <section className="profile-section" aria-labelledby="statsHeading">
        <div className="profile-section-header">
          <h2 id="statsHeading">Statistik rating</h2>
          <div className="profile-chart-tabs" role="tablist" aria-label="Pilih kategori grafik rating">
            {CHART_TABS.map(([cat, label]) => (
              <button
                key={cat}
                className={"profile-chart-tab" + (cat === category ? " is-active" : "")}
                data-cat={cat}
                role="tab"
                aria-selected={cat === category ? "true" : "false"}
                type="button"
                onClick={() => setCategory(cat)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <RatingChart points={points || []} category={category} />
      </section>
      <section className="profile-section" aria-labelledby="recentHeading">
        <div className="profile-section-header">
          <h2 id="recentHeading">Game terbaru</h2>
          <a href="/library" data-route-link="" className="profile-see-all">Lihat semua di Game Library</a>
        </div>
        <div id="recentGamesList" className="gh-list">
          {games.map((g, i) => (
            <GameHistoryRow key={g.id != null ? g.id : "i" + i} game={g} reviewHref={g.id != null ? "/gamereview?savedGameId=" + encodeURIComponent(g.id) : undefined} />
          ))}
        </div>
        <p className="profile-empty-msg" id="recentGamesEmpty" hidden={!emptyShown}>
          {status === "error" ? (
            "Gagal memuat data. Coba muat ulang halaman."
          ) : (
            <>
              Belum ada partai online tercatat.{" "}
              <a href="/play" data-route-link="">Mulai bermain</a>{" "}
              untuk mengisi riwayat di sini.
            </>
          )}
        </p>
      </section>
    </main>
  );
}
