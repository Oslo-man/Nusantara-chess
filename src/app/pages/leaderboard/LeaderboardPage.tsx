import { AuthGateOverlay } from "../../components/AuthGateOverlay";
import { useCurrentUser, useSiteNav } from "../../lib/auth";
import { useRuntime } from "../../lib/runtime";
import type { PageProps } from "../../ssr/types";
import { LeaderboardMain } from "./LeaderboardMain";

export function LeaderboardPage({ ssr }: PageProps) {
  const runtime = useRuntime([]);
  const { user, ready } = useCurrentUser(runtime);
  useSiteNav(ready, user);
  return (
    <>
      <AuthGateOverlay hidden />
      <LeaderboardMain data={ssr && ssr.kind === "leaderboard" ? ssr : undefined} enabled={ready} username={user && user.username ? user.username : null} />
    </>
  );
}
