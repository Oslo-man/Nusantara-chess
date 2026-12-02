import { useRef, useState } from "react";
import { DefaultAvatar } from "../profile/ProfileAvatar";
import { announceUserUpdated, getApi, resizeAvatar } from "../../lib/runtime";
import type { NcApiError, NcUser } from "../../lib/runtime";

interface HomeSummaryCardProps {
  user: NcUser | null;
  onUserUpdated: (user: NcUser) => void;
}

const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

export function HomeSummaryCard({ user, onUserUpdated }: HomeSummaryCardProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);

  const guest = !!(user && user.isGuest);
  const rating = (v: number | undefined) => (!user || guest || v == null ? "—" : v);
  const wins = (user && user.wins) || 0;
  const losses = (user && user.losses) || 0;
  const draws = (user && user.draws) || 0;
  const total = wins + losses + draws;
  const photo = user && user.profilePhoto && failedPhoto !== user.profilePhoto ? user.profilePhoto : null;

  async function onFile(file: File | undefined) {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await resizeAvatar(file);
      const updated = await getApi().updateProfile({ profilePhoto: dataUrl });
      setFailedPhoto(null);
      onUserUpdated(updated);
      announceUserUpdated(updated);
    } catch (err) {
      alert((err as NcApiError).message || "Gagal mengganti foto profil. Coba lagi.");
    } finally {
      setUploading(false);
    }
  }

  async function editName() {
    if (renaming || !user) return;
    const current = user.username || "";
    const input = window.prompt("Masukkan nama baru (3-20 karakter: huruf, angka, underscore).", current);
    if (input === null) return;
    const next = input.trim();
    if (next === current) return;
    if (!USERNAME_PATTERN.test(next)) {
      alert("Username harus 3-20 karakter, huruf/angka/underscore saja.");
      return;
    }
    setRenaming(true);
    try {
      onUserUpdated(await getApi().updateProfile({ username: next }));
    } catch (err) {
      alert((err as NcApiError).message || "Gagal mengganti nama. Coba lagi.");
    } finally {
      setRenaming(false);
    }
  }

  return (
    <section className="home-summary-card" aria-labelledby="menu-username">
      <div className="home-summary-top">
        <div className="home-summary-avatar-wrap">
          <button
            type="button"
            className="home-summary-avatar"
            id="home-avatar"
            aria-label="Ganti foto profil"
            title="Ganti foto profil"
            disabled={uploading}
            onClick={() => fileRef.current && fileRef.current.click()}
          >
            {uploading ? "…" : photo ? <img src={photo} alt="" onError={() => setFailedPhoto(photo)} /> : <DefaultAvatar />}
          </button>
          <span className="home-summary-avatar-edit" aria-hidden="true">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </span>
          <input
            type="file"
            id="home-avatar-input"
            accept="image/png,image/jpeg,image/webp"
            className="visually-hidden"
            aria-hidden="true"
            ref={fileRef}
            onChange={(e) => onFile(e.target.files ? e.target.files[0] : undefined)}
          />
        </div>
        <div>
          <h1 id="menu-username">{user ? user.username : null}</h1>
          <button type="button" className="home-edit-name-btn" id="home-edit-name" hidden={guest} onClick={editName}>Edit Nama</button>
        </div>
      </div>
      <div className="home-rating-row">
        <div className="home-rating-box">
          <span className="home-rating-label"><img className="home-cat-icon" src="/images/bullet.svg" alt="" width="20" height="20" />Bullet</span>
          <span className="home-rating-value" id="home-elo-bullet">{rating(user ? user.eloBullet : undefined)}</span>
        </div>
        <div className="home-rating-box">
          <span className="home-rating-label"><img className="home-cat-icon" src="/images/blitz.svg" alt="" width="20" height="20" />Blitz</span>
          <span className="home-rating-value" id="home-elo-blitz">{rating(user ? user.eloBlitz : undefined)}</span>
        </div>
        <div className="home-rating-box">
          <span className="home-rating-label"><img className="home-cat-icon" src="/images/rapid.svg" alt="" width="20" height="20" />Rapid</span>
          <span className="home-rating-value" id="home-elo-rapid">{rating(user ? user.eloRapid : undefined)}</span>
        </div>
      </div>
      <p className="home-record-line" id="home-record-line">
        {user
          ? total > 0
            ? total + " partai dimainkan · " + wins + "M / " + losses + "K / " + draws + "R"
            : "Belum ada partai online tercatat — coba mulai satu di bawah."
          : null}
      </p>
    </section>
  );
}
