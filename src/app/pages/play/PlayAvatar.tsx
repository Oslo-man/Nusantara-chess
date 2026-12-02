import { useState } from "react";
import { DefaultAvatar } from "../profile/ProfileAvatar";

/** Foto pemain/lawan; bila kosong atau gagal dimuat jatuh ke ikon bawaan. */
export function PlayAvatar({ photo, className }: { photo?: string | null; className: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = !!photo && failed !== photo;
  return show ? <img className={className} src={photo as string} alt="" onError={() => setFailed(photo as string)} /> : <span className="avatar-default-wrap"><DefaultAvatar /></span>;
}
