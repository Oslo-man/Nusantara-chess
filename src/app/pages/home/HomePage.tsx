import { useRuntime } from "../../lib/runtime";
import type { NcUser } from "../../lib/runtime";
import { getApi } from "../../lib/runtime";
import { useNav } from "../../lib/useNav";
import type { PageProps } from "../../ssr/types";
import { AuthModal } from "./AuthModal";
import { HomeDashboard } from "./HomeDashboard";
import { LandingView } from "./LandingView";
import { LevelSelectModal } from "./LevelSelectModal";
import { useHome } from "./useHome";

export function HomePage({ ssr }: PageProps) {
  const runtime = useRuntime([]);
  const { search } = useNav();
  const home = useHome(runtime, search);

  // Level sudah dipilih di perangkat/tab lain: ambil data terbaru lalu tampilkan pesannya.
  async function levelAlreadyChosen(message: string) {
    let fresh: NcUser | null = null;
    try {
      fresh = await getApi().me();
    } catch {
      fresh = null;
    }
    try {
      if (fresh && fresh.levelChosen) home.showMenu(fresh);
    } finally {
      setTimeout(() => alert(message), 0);
    }
  }

  return (
    <>
      <LandingView
        topPlayers={ssr && ssr.kind === "home" ? ssr.topPlayers : undefined}
        hidden={home.view !== "landing"}
        onOpenAuth={() => home.openAuth("login")}
      />
      <AuthModal
        open={home.authOpen}
        tab={home.authTab}
        onTabChange={home.setAuthTab}
        onClose={home.closeAuth}
        onAuthenticated={home.showMenu}
        registerNotice={home.registerNotice}
        countriesReady={runtime}
      />
      <LevelSelectModal visible={home.view === "level"} onChosen={home.showMenu} onAlreadyChosen={levelAlreadyChosen} />
      <HomeDashboard visible={home.view === "menu"} user={home.user} onUserUpdated={home.setUser} />
    </>
  );
}
