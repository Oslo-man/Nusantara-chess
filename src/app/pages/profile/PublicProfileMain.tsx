import { GameHistoryRow } from "../../components/GameHistoryRow";
import { Link } from "../../components/Link";
import type { LibraryGame, ProfileUser } from "../../lib/runtime";
import { ProfileHero } from "./ProfileHero";
import type { MoreLabel } from "./usePublicProfile";

export function PublicProfileNotFoundMain({ username }: { username: string }) {
  return (
    <main className="profile-page">
      <section className="profile-hero">
        <h1>Pemain tidak ditemukan</h1>
        <p className="profile-joined">{"Tidak ada pemain dengan username \"" + username + "\"."}</p>
        <Link href="/leaderboard">Kembali ke Leaderboard</Link>
      </section>
    </main>
  );
}

interface PublicProfileMainProps {
  user: ProfileUser | null;
  games: LibraryGame[];
  notFound: boolean;
  more: { hidden: boolean; busy: boolean; label: MoreLabel; onClick: () => void };
  loaded: boolean;
}

export function PublicProfileMain({ user, games, notFound, more, loaded }: PublicProfileMainProps) {
  return (
    <main className="profile-page">
      <ProfileHero user={user} fallbackHeading={notFound ? "Pemain tidak ditemukan" : undefined} />
      <section className="profile-section" aria-labelledby="recentHeading">
        <div className="profile-section-header">
          <h2 id="recentHeading">Partai</h2>
        </div>
        <div id="recentGamesList" className="gh-list">
          {games.map((g, i) => (
            <GameHistoryRow key={g.id != null ? g.id : "i" + i} game={g} reviewHref={g.id != null ? "/gamereview?publicGameId=" + encodeURIComponent(String(g.id)) : undefined} />
          ))}
        </div>
        <div className="gh-more" id="recentGamesMore" hidden={more.hidden}>
          <button type="button" className="gh-more-btn" id="recentViewAllBtn" disabled={more.busy} onClick={more.onClick}>{more.label}</button>
        </div>
        <p className="profile-empty-msg" id="recentGamesEmpty" hidden={!loaded || games.length > 0}>Belum ada partai online tercatat.</p>
      </section>
      <p className="profile-not-found" id="profileNotFound" hidden={!notFound}>Pemain tidak ditemukan.</p>
    </main>
  );
}
