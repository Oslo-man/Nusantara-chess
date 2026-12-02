import { useEffect, useRef, useState } from "react";

export function DefaultAvatar() {
  return (
    <svg className="avatar-default-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <circle cx="12" cy="8" r="4.2" />
      <path d="M3.8 21.2c0-4.5 3.7-8.1 8.2-8.1s8.2 3.6 8.2 8.1z" />
    </svg>
  );
}

/** Foto profil; bila gagal dimuat (termasuk gagal sebelum hidrasi) jatuh ke ikon bawaan. */
export function ProfileAvatar({ photo }: { photo?: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = imgRef.current;
    if (photo && img && img.complete && img.naturalWidth === 0) setFailed(photo);
  }, [photo]);
  const showPhoto = !!photo && failed !== photo;
  return (
    <div className="profile-avatar" id="profileAvatar">
      {showPhoto ? <img ref={imgRef} src={photo as string} alt="" onError={() => setFailed(photo as string)} /> : <DefaultAvatar />}
    </div>
  );
}
