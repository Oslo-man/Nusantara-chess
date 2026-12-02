import { ProfileAvatar } from "./ProfileAvatar";
import { formatJoinedLabel } from "./public-profile-format";

export interface HeroUser {
  username: string;
  createdAt: number | string | null;
  profilePhoto?: string | null;
  eloBullet: number;
  eloBlitz: number;
  eloRapid: number;
  puzzleRating: number;
  wins: number;
  draws: number;
  losses: number;
  puzzleSolved: number;
}

interface ProfileHeroProps {
  user: HeroUser | null;
  /** judul saat `user` belum ada (mis. "Pemain tidak ditemukan") */
  fallbackHeading?: string;
  /** ada baris negara (hanya profil sendiri) */
  showCountry?: boolean;
  country?: string;
}

export function ProfileHero({ user, fallbackHeading, showCountry, country }: ProfileHeroProps) {
  return (
    <section className="profile-hero" aria-labelledby="profileNameHeading">
      <div className="profile-hero-top">
        <ProfileAvatar photo={user ? user.profilePhoto : null} />
        <div className="profile-hero-info">
          <h1 id="profileNameHeading">{user ? user.username : fallbackHeading || null}</h1>
          <p className="profile-joined" id="profileJoined">{user ? formatJoinedLabel(user.createdAt) : null}</p>
          {showCountry && (
            <p className="profile-joined" id="profileCountry" hidden={!country}>{country || null}</p>
          )}
        </div>
      </div>
      <div className="profile-rating-grid">
        <div className="profile-rating-card">
          <span className="profile-rating-label">Bullet</span>
          <span className="profile-rating-value" id="ratingBullet">{user ? user.eloBullet : "—"}</span>
        </div>
        <div className="profile-rating-card">
          <span className="profile-rating-label">Blitz</span>
          <span className="profile-rating-value" id="ratingBlitz">{user ? user.eloBlitz : "—"}</span>
        </div>
        <div className="profile-rating-card">
          <span className="profile-rating-label">Rapid</span>
          <span className="profile-rating-value" id="ratingRapid">{user ? user.eloRapid : "—"}</span>
        </div>
        <div className="profile-rating-card profile-rating-card-puzzle">
          <span className="profile-rating-label">Puzzle</span>
          <span className="profile-rating-value" id="ratingPuzzle">{user ? user.puzzleRating : "—"}</span>
        </div>
      </div>
      <div className="profile-record-row">
        <div className="profile-record-item">
          <span className="profile-record-value profile-record-win" id="recordWins">{user ? user.wins : 0}</span>
          <span className="profile-record-label">Menang</span>
        </div>
        <div className="profile-record-item">
          <span className="profile-record-value profile-record-draw" id="recordDraws">{user ? user.draws : 0}</span>
          <span className="profile-record-label">Remi</span>
        </div>
        <div className="profile-record-item">
          <span className="profile-record-value profile-record-loss" id="recordLosses">{user ? user.losses : 0}</span>
          <span className="profile-record-label">Kalah</span>
        </div>
        <div className="profile-record-item">
          <span className="profile-record-value" id="recordPuzzleSolved">{user ? user.puzzleSolved : 0}</span>
          <span className="profile-record-label">Puzzle terpecahkan</span>
        </div>
      </div>
    </section>
  );
}
