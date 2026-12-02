import { useState } from "react";
import { DefaultAvatar } from "../profile/ProfileAvatar";
import { useReviewCtx } from "./ReviewContext";

/** Foto profil bila nama pemain sama dengan akun yang masuk, selain itu ikon bawaan. */
export function ReviewAvatar({ name, className }: { name: string | null | undefined; className?: string }) {
  const { user } = useReviewCtx();
  const [failed, setFailed] = useState<string | null>(null);
  const mine = user && user.username ? String(user.username).toLowerCase() : "";
  const photo = mine && name && String(name).toLowerCase() === mine && user && user.profilePhoto ? (user.profilePhoto as string) : null;
  const show = !!photo && failed !== photo;
  return <div className={className}>{show ? <img className="profile-avatar-img" src={photo as string} alt="" onError={() => setFailed(photo as string)} /> : <DefaultAvatar />}</div>;
}

export function Name({ id, side }: { id: string; side: "w" | "b" }) {
  const { state } = useReviewCtx();
  const meta = state.meta;
  const name = meta && (side === "w" ? meta.white : meta.black);
  const elo = meta && (side === "w" ? meta.whiteElo : meta.blackElo);
  return (
    <div className="bc-name" id={id} data-side={side}>
      <ReviewAvatar name={name} className="pb-avatar" />
      <div className="pb-text">
        <span className="pb-name">{(name || (side === "w" ? "Putih" : "Hitam")) + (elo ? " (" + elo + ")" : "")}</span>
        <span className="pb-meta" />
      </div>
    </div>
  );
}
