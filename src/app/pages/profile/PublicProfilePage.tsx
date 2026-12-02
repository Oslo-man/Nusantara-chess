import { useCurrentUser, useSiteNav } from "../../lib/auth";
import { useRuntime } from "../../lib/runtime";
import { useNav } from "../../lib/useNav";
import type { PageProps } from "../../ssr/types";
import { PublicProfileMain, PublicProfileNotFoundMain } from "./PublicProfileMain";
import { usePublicProfile } from "./usePublicProfile";

function usernameFromPath(path: string): string {
  const raw = path.split("/")[2] || "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function PublicProfilePage({ ssr }: PageProps) {
  const runtime = useRuntime([]);
  const { user: me, ready } = useCurrentUser(runtime);
  const username = usernameFromPath(useNav().path);
  useSiteNav(ready, me);
  const data = ssr && ssr.kind === "public-profile" ? ssr : undefined;
  const profile = usePublicProfile(data, runtime && !ssr, username);

  if (ssr && ssr.kind === "profile-not-found") return <PublicProfileNotFoundMain username={ssr.username} />;
  return (
    <PublicProfileMain
      user={profile.user}
      games={profile.games}
      notFound={profile.notFound}
      more={profile.more}
      loaded={!!profile.user || profile.notFound}
    />
  );
}
